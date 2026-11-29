import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ambiente } from '../../config/ambiente'
import { Database } from '../../database/database'
import { decifrar, cifrar } from '../perfil/cifra'
import { PerfilService } from '../perfil/perfil.service'
import type { FonteCientifica, MemoriaTreino, PerfilTreino, PlanoPersistido } from './contratos'
import { exerciciosSeguros, porCodigo } from './exercicios-seguros'
import { GERADOR_MODELO, type GeradorModelo } from './gemini.service'
import { LiteraturaService } from './literatura.service'
import { validarPlano } from './plano-schema'
import type { GerarPlanoDto, TriagemDto } from './ia.dto'
import { CiclosService } from './ciclos.service'

interface LinhaTriagem {
  versao_perfil: number
  dados_cifrados: Buffer
}

interface LinhaPlano {
  id: string
  dados: Omit<PlanoPersistido, 'id' | 'criadoEm'>
  criado_em: Date
  inicio_ciclo: Date | null
}

const respostaSeguranca = {
  texto: 'A triagem não é uma avaliação clínica. A geração automática de treino não substitui orientação de profissional qualificado.',
}

function validarAdulto(perfil: PerfilTreino) {
  if (perfil.idade !== null && perfil.idade < 18) {
    throw new ForbiddenException('A geração automática está disponível somente para adultos. Procure orientação profissional.')
  }
}

function validarPerfilCompleto(perfil: PerfilTreino) {
  const completo = perfil.idade !== null
    && perfil.objetivo !== null
    && perfil.nivel !== null
    && perfil.localTreino !== null
    && perfil.diasTreino !== null
    && perfil.tempoTreino !== null

  if (!completo) {
    throw new BadRequestException('Complete idade e preferências de treinamento no Perfil antes da triagem.')
  }
  validarAdulto(perfil)
}

function mensagensTriage(permitida: boolean) {
  return permitida
    ? 'Triagem registrada. Sinais de risco podem mudar. Pare a atividade se sentir dor ou mal-estar.'
    : 'A geração automática não foi liberada pela triagem. Procure um profissional de saúde ou de Educação Física.'
}

function persistirExercicio(
  dose: Omit<PlanoPersistido['dias'][number]['dia']['exercicios'][number], 'repeticoesTexto'>,
) {
  const repeticoesTexto = dose.duracaoSegundos === null
    ? dose.repeticoesMin === dose.repeticoesMax
      ? String(dose.repeticoesMin)
      : dose.repeticoesMin + ' a ' + dose.repeticoesMax
    : dose.duracaoSegundos + ' segundos'
  return {
    ...dose,
    repeticoesTexto,
  }
}

@Injectable()
export class IaService {
  private readonly tentativasPorUsuario = new Map<string, { desde: number; quantidade: number }>()

  constructor(
    private readonly db: Database,
    private readonly perfilService: PerfilService,
    private readonly literatura: LiteraturaService,
    private readonly ciclos: CiclosService,
    @Inject(GERADOR_MODELO) private readonly gerador: GeradorModelo,
  ) {}

  status() {
    const config = ambiente()
    return {
      provedor: config.llmProvider,
      modelo: config.geminiModel,
      configurado: Boolean(config.geminiApiKey),
      timeoutMs: config.geminiTimeoutMs,
      limiteSaidaTokens: config.geminiMaxOutputTokens,
      pesquisaCientifica: 'Europe PMC',
    }
  }

  private async perfil(usuarioId: string) {
    const perfil = await this.perfilService.ler(usuarioId) as PerfilTreino
    return { ...perfil, equipamentos: perfil.equipamentos ?? [] }
  }

  private async lerTriagem(usuarioId: string) {
    const { rows: [item] } = await this.db.query<LinhaTriagem>(`
      SELECT versao_perfil, dados_cifrados
      FROM triagens_prontidao
      WHERE usuario_id = $1
    `, [usuarioId])
    return item
  }

  async estadoTriagem(usuarioId: string) {
    const perfil = await this.perfil(usuarioId)
    const item = await this.lerTriagem(usuarioId)
    if (!item) return { respondida: false, atualizada: false, liberada: false, ...respostaSeguranca }

    const conteudo = JSON.parse(decifrar(item.dados_cifrados, usuarioId)) as { liberada: boolean }
    const atualizada = item.versao_perfil === perfil.versao
    return {
      respondida: true,
      atualizada,
      liberada: atualizada && conteudo.liberada,
      ...respostaSeguranca,
    }
  }

  async salvarTriagem(usuarioId: string, respostas: TriagemDto) {
    const perfil = await this.perfil(usuarioId)
    if (perfil.idade === null) {
      throw new BadRequestException('Informe sua idade no Perfil antes de responder à triagem.')
    }
    validarAdulto(perfil)
    const anterior = await this.lerTriagem(usuarioId)
    if (anterior && anterior.versao_perfil === perfil.versao) {
      const estadoAnterior = JSON.parse(decifrar(anterior.dados_cifrados, usuarioId)) as { liberada: boolean }
      if (!estadoAnterior.liberada) {
        throw new ForbiddenException('A triagem já identificou um sinal de risco. Procure um profissional qualificado antes de qualquer nova tentativa.')
      }
    }
    const sinalDeRisco = respostas.dorNoPeito
      || respostas.desmaios
      || respostas.tonturaImportante
      || respostas.lesaoAtual
      || respostas.condicaoDeSaude
      || respostas.restricaoMedica
      || Boolean(perfil.limitacoes)
    const liberada = respostas.confirmouLeitura && !sinalDeRisco
    const dadosCifrados = cifrar(JSON.stringify({ ...respostas, liberada }), usuarioId)

    await this.db.query(`
      INSERT INTO triagens_prontidao (usuario_id, dados_cifrados, versao_perfil)
      VALUES ($1, $2, $3)
      ON CONFLICT (usuario_id) DO UPDATE
      SET dados_cifrados = EXCLUDED.dados_cifrados,
        versao_perfil = EXCLUDED.versao_perfil,
        respondida_em = now()
    `, [usuarioId, dadosCifrados, perfil.versao])

    return { respondida: true, atualizada: true, liberada, mensagem: mensagensTriage(liberada), ...respostaSeguranca }
  }

  private limitarGeracoes(usuarioId: string) {
    const agora = Date.now()
    const limiteMs = 60 * 60 * 1000
    const quantidadeMaxima = ambiente().geracoesIaPorHora
    const atual = this.tentativasPorUsuario.get(usuarioId)

    if (!atual || agora - atual.desde >= limiteMs) {
      this.tentativasPorUsuario.set(usuarioId, { desde: agora, quantidade: 1 })
    } else if (atual.quantidade >= quantidadeMaxima) {
      throw new ConflictException('Limite horário de geração atingido. Tente novamente mais tarde.')
    } else {
      atual.quantidade += 1
    }

    for (const [id, janela] of this.tentativasPorUsuario) {
      if (agora - janela.desde >= limiteMs) this.tentativasPorUsuario.delete(id)
    }
  }

  async gerar(usuarioId: string, pedido: GerarPlanoDto): Promise<PlanoPersistido> {
    if (pedido.consentimentoDadosNaoIdentificaveis !== true) {
      throw new BadRequestException('Confirme o envio de preferências não identificáveis aos serviços externos.')
    }

    const config = ambiente()
    if (!this.gerador.configurado()) {
      throw new ServiceUnavailableException('A geração por IA não está configurada. O modo local e os treinos existentes continuam disponíveis.')
    }

    const perfil = await this.perfil(usuarioId)
    validarPerfilCompleto(perfil)
    const triagem = await this.lerTriagem(usuarioId)
    if (!triagem || triagem.versao_perfil !== perfil.versao) {
      throw new ConflictException('Responda novamente à triagem de prontidão após atualizar o Perfil.')
    }

    const estado = JSON.parse(decifrar(triagem.dados_cifrados, usuarioId)) as { liberada: boolean }
    if (!estado.liberada) {
      throw new ForbiddenException('A triagem não liberou a geração automática. Procure um profissional qualificado.')
    }
    if (perfil.limitacoes) {
      throw new ForbiddenException('O Perfil contém uma limitação informada. Procure um profissional qualificado antes de gerar um treino.')
    }

    const duracaoSemanas = pedido.duracaoSemanas ?? 4
const memoria = await this.ciclos.memoria(usuarioId)
const fontes = await this.literatura.pesquisar(perfil)

if (fontes.length === 0) {
  throw new ServiceUnavailableException(
    'Não foram encontradas fontes científicas com resumo disponível. O treino não foi gerado.',
  )
}

const maximoTentativas = 3

let motivoCorrecao: string | undefined
let tokensEntradaTotal: number | null = null
let tokensSaidaTotal: number | null = null

for (
  let tentativa = 1;
  tentativa <= maximoTentativas;
  tentativa += 1
) {
  this.limitarGeracoes(usuarioId)

  console.log(
    `[TreinaAi] Geração do planejamento: tentativa ${tentativa}/${maximoTentativas}`,
  )

  const resultado = await this.gerador.gerar(
    perfil,
    fontes,
    duracaoSemanas,
    memoria,
    motivoCorrecao,
  )

  if (resultado.tokensEntrada !== null) {
    tokensEntradaTotal =
      (tokensEntradaTotal ?? 0) + resultado.tokensEntrada
  }

  if (resultado.tokensSaida !== null) {
    tokensSaidaTotal =
      (tokensSaidaTotal ?? 0) + resultado.tokensSaida
  }

  let plano: ReturnType<typeof validarPlano>

  try {
    plano = validarPlano(
      resultado.plano,
      perfil,
      duracaoSemanas,
    )
  } catch (erro) {
    if (!(erro instanceof BadRequestException)) {
      throw erro
    }

    motivoCorrecao = erro.message

    console.warn(
      `[TreinaAi] Planejamento rejeitado na tentativa ${tentativa}:`,
      motivoCorrecao,
    )

    continue
  }

  console.log(
    `[TreinaAi] Planejamento aprovado na tentativa ${tentativa}.`,
  )

  return this.persistir(
    usuarioId,
    perfil,
    plano,
    fontes,
    memoria,
    tokensEntradaTotal,
    tokensSaidaTotal,
  )
}

throw new BadRequestException(
  'Não foi possível gerar um planejamento compatível com todas as regras de segurança. Nenhum plano foi salvo.',
)
  }

  private async persistir(
    usuarioId: string,
    perfil: PerfilTreino,
    plano: ReturnType<typeof validarPlano>,
    fontes: FonteCientifica[],
    memoria: MemoriaTreino,
    tokensEntrada: number | null,
    tokensSaida: number | null,
  ): Promise<PlanoPersistido> {
    const fundamentacao = fontes.length >= 2 ? 'recuperada' : 'limitada'
    const mensagemFundamentacao = fundamentacao === 'recuperada'
      ? 'Literatura recuperada no Europe PMC. As fontes contextualizam o plano, sem representar validação clínica do treino.'
      : 'Foi encontrado apenas um resumo relevante. A base científica disponível é limitada e não valida clinicamente o treino.'

    return this.db.transacao(async (cliente) => {
      const dados = {
        nome: plano.nome,
        objetivo: perfil.objetivo,
        duracaoSemanas: plano.duracaoSemanas,
        periodizacao: plano.periodizacao,
        objetivoCiclo: plano.objetivoCiclo,
        fases: plano.fases,
        semanaModelo: plano.semana,
        memoriaInicial: {
          sessoesRecentes: memoria.sessoesRecentes,
          aderencia: memoria.aderencia,
          mediaEsforco: memoria.mediaEsforco,
          mediaRecuperacao: memoria.mediaRecuperacao,
          cargaRegistrada: memoria.cargaRegistrada,
        },
        semana: plano.semana,
        fontes,
        fundamentacao,
        mensagemFundamentacao,
      }
      const { rows: [novoPlano] } = await cliente.query<{
        id: string
        criado_em: Date
        inicio_ciclo: Date
      }>(`
        INSERT INTO planos_personalizados (
          usuario_id, nome, objetivo, modelo, tokens_entrada, tokens_saida, versao_perfil,
          dados, duracao_semanas, periodizacao, inicio_ciclo
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
        RETURNING id, criado_em, inicio_ciclo
      `, [
        usuarioId,
        plano.nome,
        perfil.objetivo,
        ambiente().geminiModel,
        tokensEntrada,
        tokensSaida,
        perfil.versao,
        JSON.stringify(dados),
        plano.duracaoSemanas,
        plano.periodizacao,
      ])

      const dias: PlanoPersistido['dias'] = []
      for (const dia of plano.semana) {
        const { rows: [treino] } = await cliente.query<{ id: number }>(`
          INSERT INTO treinos (
            nome, categoria, descricao, nivel, estimativa_minutos, usuario_id,
            plano_ia_id, local_treino
          )
          VALUES ($1, 'PERSONALIZADO', $2, $3, $4, $5, $6, $7)
          RETURNING id
        `, [
          dia.titulo,
          plano.nome,
          perfil.nivel,
          dia.estimativaMinutos,
          usuarioId,
          novoPlano.id,
          dia.local,
        ])

        const versaoId = treino.id + ':1'
        const dadosDia = {
          planoId: novoPlano.id,
          diaSemana: dia.diaSemana,
          foco: dia.foco,
          gruposMusculares: dia.gruposMusculares,
          local: dia.local,
          aquecimento: dia.aquecimento,
          duracaoSemanas: plano.duracaoSemanas,
          semanaModelo: true,
          seguranca: [
            'Mantenha esforço confortável e interrompa se sentir dor, tontura ou mal-estar.',
            'Use amplitude controlada e ajuste a carga para conseguir manter a técnica.',
            'As orientações são gerais e não substituem um profissional qualificado.',
          ],
          fontes,
          fundamentacao,
          mensagemFundamentacao,
        }
        await cliente.query(`
          INSERT INTO treino_versoes (id, treino_id, numero, metadados)
          VALUES ($1, $2, 1, $3)
        `, [versaoId, treino.id, JSON.stringify(dadosDia)])

        const exercicios = []
        for (let posicao = 0; posicao < dia.exercicios.length; posicao += 1) {
          const dose = dia.exercicios[posicao]
          const seguro = porCodigo.get(dose.codigo)!
          const repeticoesTexto = dose.duracaoSegundos === null
            ? dose.repeticoesMin === dose.repeticoesMax
              ? String(dose.repeticoesMin)
              : dose.repeticoesMin + ' a ' + dose.repeticoesMax
            : dose.duracaoSegundos + ' segundos'
          const { rows: [exercicio] } = await cliente.query<{ id: number }>(`
            INSERT INTO exercicios (nome) VALUES ($1)
            ON CONFLICT ((lower(nome))) DO UPDATE SET nome = EXCLUDED.nome
            RETURNING id
          `, [seguro.nome])
          await cliente.query(`
            INSERT INTO treino_exercicios (
              versao_id, posicao, exercicio_id, series, repeticoes, descanso,
              instrucoes, equipamentos, caracteristicas
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
          `, [
            versaoId,
            posicao,
            exercicio.id,
            dose.series,
            repeticoesTexto,
            dose.descansoSegundos + ' segundos',
            seguro.instrucoes,
            seguro.equipamentos,
            JSON.stringify({
              ...seguro,
              dose,
            }),
          ])
          exercicios.push(persistirExercicio({
            ...seguro,
            ...dose,
            posicao,
          }))
        }
        dias.push({
          treinoId: treino.id,
          dia: {
            ...dia,
            exercicios,
            aquecimento: dadosDia.aquecimento,
            seguranca: dadosDia.seguranca,
          },
        })
      }

      const persistido: PlanoPersistido = {
        id: novoPlano.id,
        nome: plano.nome,
        objetivo: perfil.objetivo!,
        duracaoSemanas: plano.duracaoSemanas,
        periodizacao: plano.periodizacao,
        objetivoCiclo: plano.objetivoCiclo,
        fases: plano.fases,
        semanaAtual: 1,
        dias,
        fontes,
        fundamentacao,
        mensagemFundamentacao,
        criadoEm: novoPlano.criado_em.toISOString(),
        inicioCiclo: novoPlano.inicio_ciclo.toISOString(),
      }
      await cliente.query('UPDATE planos_personalizados SET dados = $2 WHERE id = $1', [
        novoPlano.id,
        JSON.stringify(persistido),
      ])
      return persistido
    })
  }

  async listar(usuarioId: string) {
    const { rows } = await this.db.query<LinhaPlano>(`
      SELECT id, dados, criado_em, inicio_ciclo
      FROM planos_personalizados
      WHERE usuario_id = $1
      ORDER BY criado_em DESC
      LIMIT 20
    `, [usuarioId])
    return rows.map((item) => {
      const plano = item.dados as Omit<PlanoPersistido, 'id' | 'criadoEm'>
      const inicio = item.inicio_ciclo ?? item.criado_em
      const semanaAtual = plano.duracaoSemanas
        ? Math.min(plano.duracaoSemanas, Math.max(1,
          Math.floor((Date.now() - inicio.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1))
        : null
      return {
        id: item.id,
        ...plano,
        semanaAtual,
        criadoEm: item.criado_em.toISOString(),
        inicioCiclo: item.inicio_ciclo?.toISOString() ?? null,
      }
    })
  }
}
