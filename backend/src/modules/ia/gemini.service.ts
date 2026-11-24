import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { GoogleGenAI } from '@google/genai'
import { ambiente } from '../../config/ambiente'
import type { FonteCientifica, PerfilTreino } from './contratos'
import { exerciciosSeguros } from './exercicios-seguros'
import { planoJsonSchema } from './plano-schema'

export interface ResultadoModelo {
  plano: unknown
  tokensEntrada: number | null
  tokensSaida: number | null
}

export interface GeradorModelo {
  configurado(): boolean
  gerar(perfil: PerfilTreino, fontes: FonteCientifica[]): Promise<ResultadoModelo>
}

export const GERADOR_MODELO = Symbol('GERADOR_MODELO')

function faixaEtaria(idade: number) {
  if (idade < 30) return '18 a 29 anos'
  if (idade < 60) return '30 a 59 anos'
  return '60 anos ou mais'
}

function instrucoesSistema() {
  return [
    'Você cria planos conservadores de atividade física geral para adultos.',
    'Não diagnostique, não prescreva tratamento e não sugira substituir um profissional.',
    'Retorne apenas JSON compatível com o esquema fornecido.',
    'Use exclusivamente códigos de exercícios presentes no contexto.',
    'Cada sessão deve ter 3 ou 4 exercícios, até 3 séries, 6 a 15 repetições ou 20 a 45 segundos.',
    'Use descanso de 60 a 180 segundos e respeite o tempo máximo informado.',
    'Não invente fontes. As referências serão anexadas pelo backend.',
    'Evite exercícios de alto impacto e progressões agressivas.',
  ].join(' ')
}

export function construirContextoEntrada(perfil: PerfilTreino, fontes: FonteCientifica[]) {
  const codigos = perfil.equipamentos
  return {
    faixaEtaria: faixaEtaria(perfil.idade!),
    objetivo: perfil.objetivo,
    nivel: perfil.nivel,
    local: perfil.localTreino,
    equipamentosDisponiveis: codigos,
    diasDisponiveis: Math.min(perfil.diasTreino!, 5),
    tempoMaximoMinutos: perfil.tempoTreino,
    exerciciosPermitidos: exerciciosSeguros
      .filter((exercicio) => exercicio.equipamentos.every((item) => codigos.includes(item)))
      .map(({ codigo }) => codigo),
    literatura: fontes.map(({ titulo, autores, ano, tipo, resumo }) => ({
      titulo,
      autores,
      ano,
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

  async gerar(perfil: PerfilTreino, fontes: FonteCientifica[]): Promise<ResultadoModelo> {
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
        contents: JSON.stringify(construirContextoEntrada(perfil, fontes)),
        config: {
          systemInstruction: instrucoesSistema(),
          temperature: 0.2,
          maxOutputTokens: config.geminiMaxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema: planoJsonSchema,
        },
      })

      const texto = resposta.text
      if (!texto || texto.length > 80_000) {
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
