import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { GoogleGenAI } from '@google/genai'
import { ambiente } from '../../config/ambiente'
import type { FonteCientifica, MemoriaTreino, PerfilTreino } from './contratos'
import { exerciciosCompativeis } from './exercicios-seguros'
import { faixasDeExercicios, planoJsonSchema } from './plano-schema'

export interface ResultadoModelo {
  plano: unknown
  tokensEntrada: number | null
  tokensSaida: number | null
}

export interface GeradorModelo {
  configurado(): boolean
  gerar(
    perfil: PerfilTreino,
    fontes: FonteCientifica[],
    duracaoSemanas: 4 | 8 | 12,
    memoria: MemoriaTreino,
  ): Promise<ResultadoModelo>
}

export const GERADOR_MODELO = Symbol('GERADOR_MODELO')

function faixaEtaria(idade: number) {
  if (idade < 30) return '18 a 29 anos'
  if (idade < 60) return '30 a 59 anos'
  return '60 anos ou mais'
}

function instrucoesSistema() {
  return [
    'Planeje atividade física geral para adultos, sem diagnosticar, tratar ou substituir profissionais.',
    'Use individualidade, especificidade, sobrecarga progressiva conservadora, periodização, recuperação e autorregulação.',
    'Escolha livremente uma divisão adequada: corpo inteiro, superior/inferior, push-pull-legs ou divisão específica.',
    'Não imponha divisão avançada a iniciantes e não prescreva dias intensos consecutivos para os mesmos grupos musculares.',
    'Organize apenas o microciclo semanal enviado; descreva fases do ciclo solicitado sem expandir todos os treinos futuros.',
    'Use apenas os códigos de exercícios do catálogo filtrado e respeite local, nível e equipamentos de cada sessão.',
    'Escolha o número de exercícios dentro da faixa fornecida. Pode ficar abaixo do mínimo com justificativa individualizada.',
    'Considere aquecimento, séries, repetições, duração, descanso e transição ao estimar o tempo real da sessão.',
    'Use 1 a 4 séries, até 20 repetições, execução de até 600 segundos e esforço moderado (RPE 5 a 8 ou RIR 2 a 5).',
    'Não prescreva carga máxima, falha muscular obrigatória, técnicas extremas ou progressão crescente obrigatória.',
    'Ajuste a progressão pela consistência, desempenho, esforço, recuperação e relato de dor presentes na memória compacta.',
    'Não envie ou solicite nomes, e-mails, identificadores, peso ou restrições médicas. A triagem e o bloqueio pertencem ao backend.',
    'Use a literatura fornecida sem inventar fontes, resultados ou conclusões; as referências serão anexadas pelo backend.',
    'Retorne somente JSON conforme o esquema estruturado. Não inclua códigos que não existam no catálogo.',
  ].join(' ')
}

function selecionarCatalogo(perfil: PerfilTreino) {
  const locais = perfil.localTreino === 'ambos'
    ? ['casa', 'academia']
    : [perfil.localTreino ?? 'casa']
  const permitidos = locais.flatMap((local) => exerciciosCompativeis(
    local,
    perfil.equipamentos,
    perfil.nivel ?? 'iniciante',
  ))
  const vistos = new Set<string>()
  const catalogo = permitidos.filter((exercicio) => {
    if (vistos.has(exercicio.codigo)) return false
    vistos.add(exercicio.codigo)
    return true
  })

  return catalogo.slice(0, 100).map((exercicio) => ({
    codigo: exercicio.codigo,
    nome: exercicio.nome,
    grupoPrincipal: exercicio.grupoPrincipal,
    gruposSecundarios: exercicio.gruposSecundarios,
    padrao: exercicio.padrao,
    equipamentos: exercicio.equipamentos,
    locais: exercicio.locais.filter((local) => locais.includes(local)),
    modalidade: exercicio.modalidade,
    tipoExecucao: exercicio.tipoExecucao,
    instrucoes: exercicio.instrucoes,
    preventivas: exercicio.preventivas,
  }))
}

export function construirContextoEntrada(
  perfil: PerfilTreino,
  fontes: FonteCientifica[],
  duracaoSemanas: 4 | 8 | 12 = 4,
  memoria: MemoriaTreino | null = null,
) {
  const faixa = faixasDeExercicios[perfil.tempoTreino ?? 30]
  return {
    objetivo: perfil.objetivo,
    faixaEtaria: faixaEtaria(perfil.idade!),
    nivel: perfil.nivel,
    localPreferido: perfil.localTreino,
    equipamentosDisponiveis: perfil.equipamentos,
    diasDisponiveis: perfil.diasTreino,
    tempoMaximoMinutos: perfil.tempoTreino,
    faixaDeExerciciosPorSessao: faixa,
    cicloSolicitadoSemanas: duracaoSemanas,
    estrategiasDePeriodizacaoPermitidas: ['linear', 'ondulatoria', 'autorregulada'],
    catalogo: selecionarCatalogo(perfil),
    memoriaDeTreinamento: memoria ? {
      sessoesRecentes: memoria.sessoesRecentes,
      aderencia: memoria.aderencia,
      cargaRegistrada: memoria.cargaRegistrada,
      mediaEsforco: memoria.mediaEsforco,
      mediaRecuperacao: memoria.mediaRecuperacao,
      movimentos: memoria.movimentos,
    } : null,
    literatura: fontes.map(({ titulo, autores, ano, doi, pmid, tipo, resumo }) => ({
      titulo,
      autores,
      ano,
      doi,
      pmid,
      tipo,
      resumo,
    })),
  }
}

@Injectable()
export class GeminiService implements GeradorModelo {
  configurado() {
    return Boolean(ambiente().geminiApiKey)
  }

  async gerar(
    perfil: PerfilTreino,
    fontes: FonteCientifica[],
    duracaoSemanas: 4 | 8 | 12,
    memoria: MemoriaTreino,
  ): Promise<ResultadoModelo> {
    const config = ambiente()
    if (!this.configurado()) {
      throw new ServiceUnavailableException('A geração personalizada está indisponível até configurar a chave Gemini no backend.')
    }

    try {
      const cliente = new GoogleGenAI({
        apiKey: config.geminiApiKey,
        httpOptions: {
          timeout: config.geminiTimeoutMs,
          retryOptions: { attempts: 1 },
          ...(config.geminiApiUrl ? { baseUrl: config.geminiApiUrl } : {}),
        },
      })
      const resposta = await cliente.models.generateContent({
        model: config.geminiModel,
        contents: JSON.stringify(construirContextoEntrada(perfil, fontes, duracaoSemanas, memoria)),
        config: {
          systemInstruction: instrucoesSistema(),
          temperature: 0.2,
          maxOutputTokens: config.geminiMaxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema: planoJsonSchema,
        },
      })

      const texto = resposta.text
      if (!texto || texto.length > 120_000) {
        throw new Error('Resposta do Gemini vazia ou acima do limite local.')
      }

      let plano: unknown
      try {
        plano = JSON.parse(texto)
      } catch {
        throw new Error('O Gemini retornou conteúdo que não é JSON válido.')
      }

      return {
        plano,
        tokensEntrada: resposta.usageMetadata?.promptTokenCount ?? null,
        tokensSaida: resposta.usageMetadata?.candidatesTokenCount ?? null,
      }
    } catch (erro) {
      if (erro instanceof ServiceUnavailableException || erro instanceof BadGatewayException) throw erro
      if (erro instanceof Error && erro.message.includes('JSON')) {
        throw new BadGatewayException('O provedor de IA retornou uma resposta inválida. Nenhum plano foi salvo.')
      }
      throw new ServiceUnavailableException('O provedor Gemini está indisponível ou atingiu seu limite. Nenhum plano foi salvo.')
    }
  }
}
