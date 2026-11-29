import { Injectable, ServiceUnavailableException } from '@nestjs/common'
import { ambiente } from '../../config/ambiente'
import type { FonteCientifica, PerfilTreino } from './contratos'

interface ResultadoEuropePmc {
  id?: string
  source?: string
  pmid?: string
  pmcid?: string
  doi?: string
  title?: string
  authorString?: string
  firstPublicationDate?: string
  pubYear?: string
  abstractText?: string
  isOpenAccess?: string
  pubTypeList?: { pubType?: string[] }
}

interface RespostaEuropePmc {
  resultList?: { result?: ResultadoEuropePmc[] }
}

interface ItemCache {
  expiraEm: number
  fontes: FonteCientifica[]
}

const validadeCacheMs = 30 * 60 * 1000
const cache = new Map<string, ItemCache>()

function termosObjetivo(objetivo: string) {
  const termos: Record<string, string> = {
    emagrecimento:
      '("exercise" OR "physical activity") AND ("weight loss" OR "body composition")',

    hipertrofia:
      '("resistance training" OR "strength training") AND ("muscle hypertrophy" OR "muscle growth")',

    condicionamento:
      '("aerobic exercise" OR "endurance training" OR "cardiorespiratory fitness")',

    saude:
      '("physical activity" OR "exercise training") AND ("health" OR "physical fitness")',
  }

  return termos[objetivo] ?? termos.saude
}

function consultaPerfil(perfil: PerfilTreino) {
  const objetivo = termosObjetivo(
    perfil.objetivo ?? 'saude',
  )

  const base = `(${objetivo}) AND HAS_ABSTRACT:y`

  return {
    revisoes:
      base +
      ' AND (PUB_TYPE:review OR PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis" OR PUB_TYPE:guideline)',

    ampla: base,
  }
}

function tipoPublicacao(publicacoes: string[]) {
  const texto = publicacoes.join(' ').toLowerCase()
  if (texto.includes('systematic review') || texto.includes('meta-analysis')) return 'Revisão sistemática'
  if (texto.includes('guideline')) return 'Diretriz'
  if (texto.includes('review')) return 'Revisão'
  return 'Estudo indexado'
}

function pontuacaoFonte(fonte: FonteCientifica) {
  const tipo = fonte.tipo === 'Revisão sistemática' ? 4
    : fonte.tipo === 'Diretriz' ? 3
      : fonte.tipo === 'Revisão' ? 2
        : 0
  return tipo + (fonte.resumo ? 1 : 0)
}

function mapearResultado(resultado: ResultadoEuropePmc): FonteCientifica | null {
  const id = resultado.pmid || resultado.pmcid || resultado.id
  const fonte = resultado.source || (resultado.pmcid ? 'PMC' : 'MED')
  if (!id || !resultado.title?.trim()) return null

  const url = resultado.pmid
    ? 'https://europepmc.org/article/MED/' + encodeURIComponent(resultado.pmid)
    : resultado.pmcid
      ? 'https://europepmc.org/article/PMC/' + encodeURIComponent(resultado.pmcid)
      : 'https://europepmc.org/search?query=' + encodeURIComponent('EXT_ID:' + id)
  const tipos = resultado.pubTypeList?.pubType ?? []
  const resumo = resultado.abstractText?.replace(/\s+/g, ' ').trim()

  return {
    id: fonte + ':' + id,
    titulo: resultado.title.trim(),
    autores: resultado.authorString?.trim() || null,
    ano: resultado.pubYear || resultado.firstPublicationDate?.slice(0, 4) || null,
    doi: resultado.doi || null,
    pmid: resultado.pmid || null,
    url,
    tipo: tipoPublicacao(tipos),
    resumo: resumo ? resumo.slice(0, 1200) : null,
    artigoIntegralDisponivel: resultado.isOpenAccess === 'Y' && Boolean(resultado.pmcid),
  }
}

export async function consultarEuropePmc(
  consulta: string,
  buscar: typeof fetch = fetch,
  baseUrl = ambiente().europePmcApiUrl,
): Promise<FonteCientifica[]> {
  const url = new URL(baseUrl + '/search')
  url.searchParams.set('query', consulta)
  url.searchParams.set('format', 'json')
  url.searchParams.set('resultType', 'core')
  url.searchParams.set('pageSize', '30')

  try {
    const resposta = await buscar(url, {
     signal: AbortSignal.timeout(20000),
      headers: { Accept: 'application/json', 'User-Agent': 'TreinaAi-MVP/1.0' },
    })
    if (!resposta.ok) {
  throw new Error(
    `Europe PMC retornou HTTP ${resposta.status}.`,
  )
}

    const dados = await resposta.json() as RespostaEuropePmc
    if (!Array.isArray(dados.resultList?.result)) throw new Error('Resposta do Europe PMC inválida.')
    return dados.resultList.result.map(mapearResultado).filter((item): item is FonteCientifica => Boolean(item))
 } catch (erro) {
  console.error('[TreinaAi] Falha Europe PMC:', {
    tipo: erro instanceof Error ? erro.name : 'Desconhecido',
    mensagem: erro instanceof Error ? erro.message : 'Falha desconhecida',
  })

  throw new ServiceUnavailableException(
    'A pesquisa Europe PMC está indisponível. Tente novamente mais tarde.',
  )
}
}

@Injectable()
export class LiteraturaService {
  async pesquisar(perfil: PerfilTreino) {
    const consulta = consultaPerfil(perfil)
    const chave = JSON.stringify(consulta)
    const existente = cache.get(chave)
    if (existente && existente.expiraEm > Date.now()) return existente.fontes

    const revisoes = await consultarEuropePmc(consulta.revisoes)
    let fontes = revisoes
    if (!fontes.some((fonte) => fonte.resumo)) {
      fontes = await consultarEuropePmc(consulta.ampla)
    }

    fontes.sort((a, b) => pontuacaoFonte(b) - pontuacaoFonte(a))
    const relevantes = fontes.filter((fonte) => fonte.resumo).slice(0, 5)
    cache.set(chave, { expiraEm: Date.now() + validadeCacheMs, fontes: relevantes })
    for (const [cacheKey, item] of cache) {
      if (item.expiraEm <= Date.now()) cache.delete(cacheKey)
    }
    return relevantes
  }
}
