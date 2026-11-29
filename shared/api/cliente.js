
import { operacoes } from './operacoes.js'

const authPath = '/api/v1/auth/'
const marcador = 'treinaai.conta.ativa'
const preferenciaLocal = 'treinaai.conta.modoLocal'
const eventos = ['sessao.atualizada', 'sessao.concluida', 'perfil.atualizado', 'importacao.concluida']

function lembrarConta(usuarioId) {
  try {
    if (usuarioId) window.sessionStorage.setItem(marcador, usuarioId)
    else window.sessionStorage.removeItem(marcador)
  } catch {
    // A conta continua isolada em memória se a aba bloquear o armazenamento.
  }
}

function haviaConta() {
  try {
    return window.sessionStorage.getItem(marcador)
  } catch {
    return null
  }
}

function preferirModoLocal(ativo) {
  try {
    if (ativo) window.sessionStorage.setItem(preferenciaLocal, '1')
    else window.sessionStorage.removeItem(preferenciaLocal)
  } catch {
    // A escolha ainda vale até o fim da página atual.
  }
}

function escolheuModoLocal() {
  try {
    return window.sessionStorage.getItem(preferenciaLocal) === '1'
  } catch {
    return false
  }
}

export class ErroApi extends Error {
  constructor(status, mensagem) {
    super(mensagem)
    this.status = status
  }
}

export function criarCliente(baseUrl, conectar) {
  let estado = { modo: 'restaurando', usuario: null, rede: null, tempoReal: false, mensageria: null, revisao: 0 }
  let token
  let validade
  let socket
  let timerSocket
  let renovacao
  let restauracao
  let geracao = 0
  const ouvintes = new Set()
  const eventosVistos = new Set()

  function publicar(alteracoes) {
    if (Object.entries(alteracoes).every(([chave, valor]) => estado[chave] === valor)) return

    estado = { ...estado, ...alteracoes }
    ouvintes.forEach((ouvir) => ouvir())
  }

  function invalidar() {
    publicar({ revisao: estado.revisao + 1 })
  }

  async function pedido(caminho, { metodo = 'GET', dados, headers = {}, cookie = false } = {}) {
    let resposta
    try {
      resposta = await fetch(baseUrl + caminho, {
        method: metodo,
        credentials: cookie ? 'include' : 'omit',
        headers: dados === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
        body: dados === undefined ? undefined : JSON.stringify(dados),
        signal: AbortSignal.timeout(
          caminho === '/api/v1/ia/treinos' && metodo === 'POST' ? 120_000 : 10_000,
        ),
      })
    } catch {
      publicar({ rede: false })
      throw new ErroApi(0, 'API indisponível. Confira a conexão e tente novamente.')
    }

    publicar({ rede: resposta.status < 500 })
    const conteudo = resposta.status === 204 ? null : await resposta.json().catch(() => null)
    if (!resposta.ok) {
      const mensagem = conteudo?.mensagem
      throw new ErroApi(resposta.status, Array.isArray(mensagem) ? mensagem.join(' ') : (
        mensagem || 'Não foi possível atender à solicitação.'
      ))
    }
    return { dados: conteudo, etag: resposta.headers.get('ETag') }
  }

  function auth(rota, dados, headers = {}) {
    return pedido(authPath + rota, {
      metodo: 'POST',
      dados,
      headers: { 'X-Treina-CSRF': '1', ...headers },
      cookie: true,
    }).then((resposta) => resposta.dados)
  }

  function salvarAcesso(acesso, esperado, usuarioEsperado) {
    if (esperado !== geracao) throw new ErroApi(401, 'A conta foi alterada.')
    if (usuarioEsperado && usuarioEsperado !== acesso.usuarioId) {
      throw new ErroApi(401, 'A conta do navegador mudou. Entre novamente para confirmá-la.')
    }
    token = acesso.token
    validade = Date.now() + acesso.expiresIn * 1000
    lembrarConta(acesso.usuarioId)
  }

  function serializarAuth(executar) {
    const locks = window.navigator.locks
    return locks ? locks.request('treinaai-renovar', executar) : executar()
  }

  function renovar() {
    if (!renovacao) {
      const esperado = geracao
      const usuarioEsperado = estado.usuario?.id ?? haviaConta()
      async function obter() {
        if (esperado !== geracao) throw new ErroApi(401, 'A conta foi alterada.')
        const acesso = await auth('renovar')
        salvarAcesso(acesso, esperado, usuarioEsperado)
      }

      renovacao = serializarAuth(obter).finally(() => { renovacao = undefined })
    }
    return renovacao
  }

  async function autenticado(executar) {
    const esperado = geracao
    if (!token || Date.now() >= validade - 5000) {
      try {
        await renovar()
      } catch (falha) {
        if (falha.status === 401 && esperado === geracao && estado.modo === 'conta') esquecer('indisponivel')
        throw falha
      }
    }
    try {
      const resultado = await executar(token)
      if (esperado !== geracao) throw new ErroApi(401, 'A conta foi alterada.')
      return resultado
    } catch (erro) {
      if (erro.status !== 401 || esperado !== geracao) throw erro
      try {
        await renovar()
      } catch (falha) {
        if (falha.status === 401 && esperado === geracao) {
          esquecer('indisponivel')
        }
        throw falha
      }
      const resultado = await executar(token)
      if (esperado !== geracao) throw new ErroApi(401, 'A conta foi alterada.')
      return resultado
    }
  }

  function rest(rota, opcoes = {}) {
    return autenticado((acesso) => pedido('/api/v1/' + rota, {
      ...opcoes,
      headers: { ...opcoes.headers, Authorization: 'Bearer ' + acesso },
    }))
  }

  function graphql(query, variables) {
    return autenticado(async (acesso) => {
      const { dados } = await pedido('/graphql', {
        metodo: 'POST',
        dados: { query, variables },
        headers: { Authorization: 'Bearer ' + acesso },
      })
      if (dados?.errors?.length) {
        const erro = dados.errors[0]
        throw new ErroApi(erro.extensions?.status ?? 400, erro.message)
      }
      if (!dados?.data) throw new ErroApi(502, 'Resposta inválida da API.')
      return dados.data
    })
  }

  function abrirSocket() {
    if (!conectar || socket) return

    const conexao = conectar(baseUrl, {
      path: '/realtime',
      transports: ['websocket'],
      auth: (entregar) => {
        autenticado((acesso) => Promise.resolve(acesso))
          .then((acesso) => entregar({ token: acesso }))
          .catch(() => entregar({}))
      },
    })
    socket = conexao
    conexao.on('connect', () => {
      if (socket !== conexao) return
      publicar({ tempoReal: true })
      invalidar()
    })
    conexao.on('disconnect', (motivo) => {
      if (socket !== conexao) return
      publicar({ tempoReal: false })
      if (motivo === 'io server disconnect' && estado.modo === 'conta') conexao.connect()
    })
    conexao.on('connect_error', () => {
      if (socket !== conexao) return
      publicar({ tempoReal: false })
      if (!conexao.active && estado.modo === 'conta' && !timerSocket) {
        timerSocket = window.setTimeout(() => {
          timerSocket = undefined
          if (socket === conexao) conexao.connect()
        }, 4000)
      }
    })
    for (const evento of eventos) {
      conexao.on(evento, ({ eventId }) => {
        if (socket !== conexao || eventosVistos.has(eventId)) return
        if (eventosVistos.size > 250) eventosVistos.clear()
        eventosVistos.add(eventId)
        invalidar()
      })
    }
  }

  function esquecer(modo = 'local') {
    geracao += 1
    token = undefined
    validade = undefined
    const anterior = socket
    socket = undefined
    anterior?.disconnect()
    window.clearTimeout(timerSocket)
    timerSocket = undefined
    eventosVistos.clear()
    if (modo !== 'indisponivel') lembrarConta(null)
    publicar({ modo, usuario: null, tempoReal: false, revisao: estado.revisao + 1 })
  }

  async function carregarConta() {
    const { dados: usuario } = await rest('usuarios/me')
    publicar({ modo: 'conta', usuario })
    abrirSocket()
    invalidar()
    return usuario
  }

  function restaurar() {
    if (escolheuModoLocal()) {
      esquecer()
      return Promise.resolve()
    }

    if (!restauracao) {
      const esperavaConta = haviaConta()
      const esperado = geracao
      restauracao = renovar().then(() => {
        if (esperado === geracao) return carregarConta()
      }).catch((erro) => {
        if (esperado !== geracao) return
        esquecer(esperavaConta ? 'indisponivel' : 'local')
        if (erro.status !== 401) publicar({ rede: false })
      }).finally(() => { restauracao = undefined })
    }
    return restauracao
  }

  async function entrar(email, senha) {
    if (estado.modo === 'conta') throw new ErroApi(409, 'Saia da conta atual antes de entrar em outra.')
    const esperado = ++geracao
    const acesso = await serializarAuth(() => auth('login', { email, senha }))
    salvarAcesso(acesso, esperado, null)
    preferirModoLocal(false)
    return carregarConta()
  }

  const treinos = operacoes(graphql)
  function mutacao(executar) {
    return async (dados) => {
      const resultado = await executar(dados)
      invalidar()
      return resultado
    }
  }

  return {
    snapshot: () => estado,
    observar(ouvir) {
      ouvintes.add(ouvir)
      return () => ouvintes.delete(ouvir)
    },
    restaurar,
    async verificarConectividade() {
      try {
        const { dados } = await pedido('/api/ready')
        publicar({ mensageria: dados.mensageria })
      } catch {
        publicar({ mensageria: null })
      }
    },
    entrar,
    async cadastrar(email, senha) {
      await auth('cadastro', { email, senha })
      return entrar(email, senha)
    },
    async sair() {
      await autenticado((acesso) => serializarAuth(() => auth('logout', undefined, {
        Authorization: 'Bearer ' + acesso,
      })))
      preferirModoLocal(true)
      esquecer()
    },
    modoLocal() {
      preferirModoLocal(true)
      esquecer()
    },
    ...treinos,
    iniciar: mutacao(treinos.iniciar),
    atualizar: mutacao(treinos.atualizar),
    concluir: mutacao(treinos.concluir),
    descartar: mutacao(treinos.descartar),
    perfil: () => rest('perfil/me'),
    salvarPerfil: (dados, etag) => mutacao(() => rest('perfil/me', {
      metodo: 'PATCH',
      dados,
      headers: { 'If-Match': etag },
    }))(),
    previaImportacao: (dados) => rest('importacoes/locais/previa', { metodo: 'POST', dados }),
    importar: mutacao((dados) => rest('importacoes/locais', { metodo: 'POST', dados })),
    estadoIa: () => rest('ia/status'),
    triagemIa: () => rest('ia/triagem'),
    salvarTriagemIa: mutacao((dados) => rest('ia/triagem', { metodo: 'POST', dados })),
    gerarPlano: mutacao((dados) => rest('ia/treinos', { metodo: 'POST', dados })),
    planosPersonalizados: () => rest('ia/treinos'),
    progressoCiclo: (id) => rest('ia/treinos/' + encodeURIComponent(id) + '/progresso'),
    relatorioCiclo: (id) => rest('ia/treinos/' + encodeURIComponent(id) + '/relatorio'),
    registrarDesempenho: (sessaoId, dados) => rest(
      'sessoes/me/' + encodeURIComponent(sessaoId) + '/desempenho',
      { metodo: 'POST', dados },
    ),
    avaliarSessao: (sessaoId, dados) => rest(
      'sessoes/me/' + encodeURIComponent(sessaoId) + '/avaliacao',
      { metodo: 'POST', dados },
    ),
  }
}
