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
    motivoCorrecao?: string,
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

    // PERIODIZAÇÃO

    'Respeite exatamente a duração do ciclo solicitado: 4, 8 ou 12 semanas.',

    'Utilize uma das seguintes estratégias de periodização: linear, ondulatoria ou autorregulada.',

    'O array fases deve conter obrigatoriamente entre 2 e 4 fases.',

    'As fases devem cobrir todas as semanas do ciclo, sem lacunas ou sobreposições.',

    'A primeira fase deve começar na semana 1 e a última deve terminar na última semana do ciclo solicitado.',

    'Exemplo para 4 semanas: fase 1 da semana 1 até 2 e fase 2 da semana 3 até 4.',

    'Exemplo para 8 semanas: fase 1 da semana 1 até 2, fase 2 da semana 3 até 5 e fase 3 da semana 6 até 8.',

    'Cada fase deve possuir semanaInicial, semanaFinal, objetivo, estrategia e recuperacao.',

    'O objetivo de cada fase deve conter entre 8 e 180 caracteres.',

    'A estratégia de cada fase deve conter entre 8 e 240 caracteres.',

    'O campo recuperacao deve ser booleano: true ou false.',

    // ORGANIZAÇÃO SEMANAL

    'Escolha uma divisão adequada ao perfil: corpo inteiro, superior/inferior, push-pull-legs ou divisão específica.',

    'Não imponha divisões avançadas a iniciantes.',

    'Organize somente um microciclo semanal representativo, sem expandir todas as semanas futuras.',

    'Respeite a quantidade de dias disponíveis no perfil.',

    'Se reduzir a frequência solicitada, informe justificativaFrequencia com pelo menos 20 caracteres.',

    'Use dias da semana representados por números inteiros de 1 a 7, sem repetir dias.',

    'Não repita os mesmos grupos musculares em dias consecutivos.',

    'Utilize somente os grupos musculares: peitoral, costas, biceps, triceps, ombros, antebracos, quadriceps, posteriores_coxa, gluteos, panturrilhas, abdomen, mobilidade e cardiovascular.',

    // EXERCÍCIOS

    'Use exclusivamente códigos de exercícios presentes no catálogo fornecido.',

    'Respeite local, nível e equipamentos disponíveis.',

    'Os locais permitidos são casa, academia e ar_livre, conforme o perfil.',

    'Não repita o mesmo exercício dentro de uma sessão.',

    'Respeite a faixa de exercícios fornecida para cada sessão.',

    'Caso utilize menos exercícios que o mínimo recomendado, informe volumeReduzidoJustificativa com pelo menos 20 caracteres.',

    'Prescreva de 1 a 3 séries para iniciantes e de 1 a 4 séries para os demais níveis.',

    'Exercícios por repetição devem conter entre 5 e 20 repetições e duracaoSegundos igual a null.',

    'Exercícios por tempo devem conter duração entre 20 e 600 segundos e ambos os campos de repetições iguais a null.',

    'O descanso máximo é de 120 segundos para exercícios cardiovasculares e 240 segundos para os demais.',

    // INTENSIDADE

    'Preencha exatamente um dos campos rpeAlvo ou rirAlvo em cada exercício.',

    'RPE deve ser um número entre 5 e 8, mantendo rirAlvo como null.',

    'RIR deve ser um inteiro entre 2 e 5, mantendo rpeAlvo como null.',

    'Exemplo válido: {"rpeAlvo": 6, "rirAlvo": null}.',

    'Exemplo válido: {"rpeAlvo": null, "rirAlvo": 3}.',

    'Nunca deixe ambos nulos e nunca preencha ambos simultaneamente.',

    // DURAÇÃO

    'Reserve 5 minutos para aquecimento.',

    'Considere 45 segundos de transição entre exercícios.',

    'Considere 3 segundos por repetição no cálculo da duração.',

    'Considere descansos entre séries, sem adicionar descanso após a última série.',

    'A estimativaMinutos deve ser igual ou superior à duração calculada, sem ultrapassar o tempo disponível no perfil.',

    'O aquecimento deve conter entre 12 e 300 caracteres.',

    // FORMATAÇÃO

    'O nome do plano e o título de cada sessão devem conter entre 3 e 80 caracteres.',

    'O foco de cada sessão deve conter entre 3 e 60 caracteres.',

    'O objetivoCiclo deve conter entre 8 e 240 caracteres.',

    // SEGURANÇA E FUNDAMENTAÇÃO

    'Não prescreva carga máxima, falha muscular obrigatória, técnicas extremas ou progressão crescente obrigatória.',

    'Ajuste a progressão pela consistência, desempenho, esforço, recuperação e relato de dor presentes na memória compacta.',

    'Não envie ou solicite nomes, e-mails, identificadores, peso ou restrições médicas.',

    'Use a literatura científica fornecida sem inventar fontes, resultados ou conclusões.',

    // VALIDAÇÃO FINAL

    'Antes de responder, confira todos os campos, fases, dias, exercícios, duração, intensidade e recuperação.',

    'Retorne exclusivamente JSON válido conforme o esquema estruturado.',

'O campo volumeReduzidoJustificativa é obrigatório em todas as sessões.',

'Se a quantidade de exercícios estiver dentro da faixa recomendada, retorne uma string vazia nesse campo.',

'Se estiver abaixo da faixa recomendada, apresente uma justificativa individualizada, verdadeira e com pelo menos 20 caracteres.',

'O campo justificativaFrequencia também é obrigatório. Quando não houver redução da frequência, retorne uma string vazia.',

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
  motivoCorrecao?: string,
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
       contents: JSON.stringify({
  ...construirContextoEntrada(
    perfil,
    fontes,
    duracaoSemanas,
    memoria,
  ),

  correcao: motivoCorrecao
    ? {
        motivo: motivoCorrecao,
        instrucao:
          'Gere novamente o planejamento completo, corrigindo o erro identificado e respeitando todas as demais regras.',
      }
    : undefined,
}),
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

const falha = erro as {
  name?: string
  status?: number
  code?: string | number
}

console.error('[TreinaAi] Falha Gemini:', {
  tipo: falha?.name,
  status: falha?.status,
  codigo: falha?.code,
  mensagem: erro instanceof Error
    ? erro.message
    : 'Erro desconhecido',
})

      if (erro instanceof ServiceUnavailableException || erro instanceof BadGatewayException) throw erro
      if (erro instanceof Error && erro.message.includes('JSON')) {
        throw new BadGatewayException('O provedor de IA retornou uma resposta inválida. Nenhum plano foi salvo.')
      }
      throw new ServiceUnavailableException('O provedor Gemini está indisponível ou atingiu seu limite. Nenhum plano foi salvo.')
    }
  }
}
