
import { existsSync } from 'node:fs'

if (existsSync('.env')) {
  process.loadEnvFile('.env')
}

function obrigatoria(nome: string): string {
  const valor = process.env[nome]
  if (!valor?.trim()) {
    throw new Error('Variável obrigatória ausente: ' + nome)
  }
  return valor
}

function chave(nome: string): Buffer {
  const valor = obrigatoria(nome)
  const bytes = Buffer.from(valor, 'base64')
  if (bytes.length !== 32 || bytes.toString('base64') !== valor) {
    throw new Error('Use uma chave de 32 bytes em base64 em ' + nome)
  }
  return bytes
}

function url(nome: string, protocolos: string[], opcional = false): string | undefined {
  const valor = opcional ? process.env[nome] : obrigatoria(nome)
  if (!valor) return undefined

  try {
    if (protocolos.includes(new URL(valor).protocol)) return valor
  } catch {
    // O valor configurado pode conter credenciais.
  }
  throw new Error('URL inválida em ' + nome)
}

function inteiro(nome: string, padrao: number, minimo: number, maximo: number) {
  const texto = process.env[nome]
  const valor = texto === undefined || texto === '' ? padrao : Number(texto)
  if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) {
    throw new Error(nome + ' fora do intervalo permitido.')
  }
  return valor
}

export function carregarAmbiente() {
  const producao = process.env.NODE_ENV === 'production'
  const porta = Number(process.env.PORT ?? '3000')
  if (!Number.isSafeInteger(porta) || porta < 1 || porta > 65535) {
    throw new Error('PORT inválida.')
  }

  const origens = (process.env.CORS_ORIGINS ?? (producao
    ? ''
    : 'http://localhost:5173,http://localhost:5174,http://localhost:5175'))
    .split(',')
    .map((origem) => origem.trim())
    .filter(Boolean)

  if (!origens.length || origens.some((origem) => {
    try {
      const endereco = new URL(origem)
      return endereco.origin !== origem || !['http:', 'https:'].includes(endereco.protocol)
        || (producao && endereco.protocol !== 'https:')
    } catch {
      return true
    }
  })) {
    throw new Error('CORS_ORIGINS deve conter origens HTTP válidas, com HTTPS em produção.')
  }

  const jwtSecret = chave('JWT_SECRET')
  const profileKey = chave('PROFILE_ENCRYPTION_KEY')
  if (jwtSecret.equals(profileKey)) {
    throw new Error('As chaves da API e do perfil precisam ser distintas.')
  }

  const databaseUrl = url('DATABASE_URL', ['postgres:', 'postgresql:'])!
  if (!/^\/treinaai(?:_[a-z0-9]+)*$/.test(new URL(databaseUrl).pathname)) {
    throw new Error('DATABASE_URL deve apontar para uma base exclusiva do TreinaAí.')
  }

  const llmProvider = process.env.LLM_PROVIDER || 'gemini'
  if (llmProvider !== 'gemini') {
    throw new Error('LLM_PROVIDER deve ser gemini.')
  }

  const geminiApiUrl = url('GEMINI_API_URL', ['https:'], true)
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  if (!/^[a-zA-Z0-9.-]{1,100}$/.test(geminiModel)) {
    throw new Error('GEMINI_MODEL inválido.')
  }

  const europePmcApiUrl = process.env.EUROPE_PMC_API_URL
    || 'https://www.ebi.ac.uk/europepmc/webservices/rest'
  if (new URL(europePmcApiUrl).origin !== 'https://www.ebi.ac.uk') {
    throw new Error('EUROPE_PMC_API_URL deve usar o host oficial do Europe PMC.')
  }

  return {
    producao,
    porta,
    host: process.env.HOST || (producao ? '0.0.0.0' : 'localhost'),
    origens,
    databaseUrl,
    amqpUrl: url('AMQP_URL', ['amqp:', 'amqps:'], true),
    jwtSecret,
    profileKey,
    llmProvider,
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    geminiModel,
    geminiApiUrl,
    geminiTimeoutMs: inteiro('GEMINI_TIMEOUT_MS', 30_000, 1_000, 120_000),
    geminiMaxOutputTokens: inteiro('GEMINI_MAX_OUTPUT_TOKENS', 4_096, 256, 8_192),
    geracoesIaPorHora: inteiro('IA_GERACOES_POR_HORA', 3, 1, 20),
    europePmcApiUrl,
  }
}

let configuracao: ReturnType<typeof carregarAmbiente> | undefined

export function ambiente() {
  configuracao ??= carregarAmbiente()
  return configuracao
}
