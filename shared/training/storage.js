
import { treinos } from './catalogo.js'

export const CHAVE_HISTORICO = 'historicoTreinaAi'
export const CHAVE_PERFIL = 'perfilTreinaAi'

const CHAVE_SESSAO = 'sessaoTreinaAi'
const EVENTO_HISTORICO = 'historicoTreinaAiAtualizado'
const EVENTO_PERFIL = 'perfilTreinaAiAtualizado'

function ler(chave, padrao, validar, armazenamento = 'localStorage') {
  try {
    const texto = window[armazenamento].getItem(chave)
    if (texto === null) return { dados: padrao, erro: false }

    const dados = JSON.parse(texto)
    if (validar(dados)) return { dados, erro: false }
  } catch {
    // Uma leitura inválida não autoriza substituir o conteúdo salvo.
  }

  return { dados: padrao, erro: true }
}

function objeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
}

export function lerPerfil() {
  return ler(CHAVE_PERFIL, {}, objeto)
}

export function lerHistorico() {
  return ler(CHAVE_HISTORICO, [], Array.isArray)
}

export function observarDados(atualizar) {
  function aoAlterarArmazenamento(evento) {
    if ([null, CHAVE_HISTORICO, CHAVE_PERFIL].includes(evento.key)) atualizar()
  }

  window.addEventListener('storage', aoAlterarArmazenamento)
  window.addEventListener(EVENTO_HISTORICO, atualizar)
  window.addEventListener(EVENTO_PERFIL, atualizar)
  window.addEventListener('focus', atualizar)

  return () => {
    window.removeEventListener('storage', aoAlterarArmazenamento)
    window.removeEventListener(EVENTO_HISTORICO, atualizar)
    window.removeEventListener(EVENTO_PERFIL, atualizar)
    window.removeEventListener('focus', atualizar)
  }
}

export function salvarPerfil(perfil) {
  const { dados, erro } = lerPerfil()
  if (erro) throw new Error('O perfil armazenado não pôde ser lido.')

  const anterior = JSON.stringify(dados)
  const atualizado = JSON.stringify({ ...dados, ...perfil })

  if (anterior !== atualizado) {
    window.localStorage.setItem(CHAVE_PERFIL, atualizado)
    window.dispatchEvent(new Event(EVENTO_PERFIL))
  }
}

export async function registrarConclusao(registro) {
  function gravar() {
    const { dados, erro } = lerHistorico()
    if (erro) throw new Error('O histórico armazenado não pôde ser lido.')

    const existente = dados.find((item) => item?.id === registro.id)
    if (existente) return existente

    window.localStorage.setItem(CHAVE_HISTORICO, JSON.stringify([...dados, registro]))
    window.dispatchEvent(new Event(EVENTO_HISTORICO))
    return registro
  }

  if (navigator.locks) return navigator.locks.request(CHAVE_HISTORICO, gravar)
  return gravar()
}

export function lerSessao() {
  const { dados } = ler(
    CHAVE_SESSAO,
    null,
    (sessao) => objeto(sessao)
      && typeof sessao.id === 'string'
      && treinos.some(({ id }) => id === sessao.treinoId)
      && typeof sessao.inicio === 'string'
      && Number.isFinite(Date.parse(sessao.inicio))
      && Array.isArray(sessao.exerciciosConcluidos)
      && sessao.exerciciosConcluidos.every(Number.isInteger),
    'sessionStorage',
  )
  return dados
}

function salvarSessao(sessao) {
  window.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao))
}

export function atualizarSessao(sessao) {
  if (lerSessao()?.id !== sessao.id) return false

  salvarSessao(sessao)
  return true
}

function gerarIdDaSessao() {
  if (window.crypto.randomUUID) return window.crypto.randomUUID()

  const bytes = window.crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function iniciarSessao(treinoId) {
  const existente = lerSessao()
  if (existente) return existente

  const sessao = {
    id: gerarIdDaSessao(),
    treinoId,
    inicio: new Date().toISOString(),
    exerciciosConcluidos: [],
  }
  salvarSessao(sessao)
  return sessao
}

export function removerSessao(id) {
  if (lerSessao()?.id === id) window.sessionStorage.removeItem(CHAVE_SESSAO)
}
