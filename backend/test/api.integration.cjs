
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { performance } = require('node:perf_hooks')
const { randomUUID } = require('node:crypto')
const { test } = require('node:test')
const { io } = require('socket.io-client')
const { criarAplicacao } = require('../dist/main')

const origem = 'http://localhost:5173'
const senha = 'Senha de testes 2026!'

test('API, PostgreSQL e WebSocket com contas isoladas', async (t) => {
  const app = await criarAplicacao()
  await app.listen(0, '127.0.0.1')
  t.after(() => app.close())
  const base = await app.getUrl()

  async function solicitar(path, { token, dados, metodo, headers = {} } = {}) {
    const resposta = await fetch(base + path, {
      method: metodo || (dados ? 'POST' : 'GET'),
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(dados && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: dados ? JSON.stringify(dados) : undefined,
    })
    const corpo = resposta.status === 204 ? null : await resposta.json()
    return { status: resposta.status, corpo, headers: resposta.headers }
  }

  const csrf = { Origin: origem, 'X-Treina-CSRF': '1' }
  async function auth(acao, dados, cookie) {
    return solicitar('/api/v1/auth/' + acao, { dados, metodo: 'POST', headers: { ...csrf, ...(cookie && { Cookie: cookie }) } })
  }
  async function conta() {
    const email = randomUUID() + '@example.test'
    assert.equal((await auth('cadastro', { email, senha })).status, 201)
    const login = await auth('login', { email, senha })
    assert.equal(login.status, 200)
    assert.equal(login.corpo.refresh, undefined)
    assert.match(login.headers.get('set-cookie'), /HttpOnly/i)
    return { token: login.corpo.token, cookie: login.headers.get('set-cookie').split(';')[0] }
  }

  async function gql(conta, query, variables) {
    return (await solicitar('/graphql', { token: conta.token, dados: { query, variables } })).corpo
  }

  assert.equal((await solicitar('/api/status')).status, 200)
  assert.equal((await solicitar('/api/ready')).corpo.banco, true)
  assert.equal((await solicitar('/api/v1/auth/renovar', { metodo: 'POST' })).status, 403)
  const preflight = await solicitar('/api/v1/perfil/me', {
    metodo: 'OPTIONS',
    headers: {
      Origin: origem,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'authorization,content-type,if-match',
    },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origem)
  assert.match(preflight.headers.get('access-control-allow-methods'), /PATCH/)
  const primeira = await conta()
  const segunda = await conta()

  async function renovar(conta) {
    const renovada = await auth('renovar', undefined, conta.cookie)
    assert.equal(renovada.status, 200)
    return { token: renovada.corpo.token, cookie: renovada.headers.get('set-cookie').split(';')[0] }
  }
  const ativa = await renovar(primeira)
  assert.notEqual(ativa.cookie, primeira.cookie)

  const inicial = await solicitar('/api/v1/perfil/me', ativa)
  assert.equal(inicial.headers.get('etag'), '"0"')
  const atualizar = (perfil, etag) => solicitar('/api/v1/perfil/me', {
    token: ativa.token, metodo: 'PATCH', dados: perfil, headers: { 'If-Match': etag },
  })
  const tentativas = await Promise.all([
    atualizar({ nome: 'Conta A', diasTreino: 3, limitacoes: 'Valor de teste' }, '"0"'),
    atualizar({ nome: 'Conta A', diasTreino: 3, limitacoes: 'Valor de teste' }, '"0"'),
  ])
  assert.deepEqual(tentativas.map(({ status }) => status).sort(), [200, 412])
  const outroPerfil = await solicitar('/api/v1/perfil/me', segunda)
  assert.equal(outroPerfil.corpo.nome, null)
  assert.equal(outroPerfil.corpo.limitacoes, null)

  const catalogo = await gql(ativa, '{ treinos { id exercicios { posicao } } }')
  assert.equal(catalogo.data?.treinos.length, 3, JSON.stringify(catalogo.errors))
  const clienteSessaoId = randomUUID()
  const inicio = 'mutation($input: IniciarSessaoInput!) { iniciarSessao(input: $input) { id revisao estado } }'
  const inputInicio = { input: { treinoId: 1, clienteSessaoId } }
  const criada = (await gql(ativa, inicio, inputInicio)).data.iniciarSessao
  const repetida = (await gql(ativa, inicio, inputInicio)).data.iniciarSessao
  assert.equal(criada.id, repetida.id)

  const exercicios = 'mutation($input: AtualizarExerciciosInput!) { atualizarExercicios(input: $input) { revisao } }'
  const input = { input: { sessaoId: criada.id, posicoes: [0, 1, 2], revisao: criada.revisao } }
  assert.ok((await gql(segunda, exercicios, input)).errors)
  const exercitado = await gql(ativa, exercicios, input)
  assert.equal(exercitado.data?.atualizarExercicios.revisao, 2, JSON.stringify(exercitado.errors))

  const concluir = 'mutation($input: ConcluirSessaoInput!) { concluirSessao(input: $input) { id duracaoSegundos estado } }'
  const conclusao = { input: { sessaoId: criada.id, revisao: 2 } }
  const finais = await Promise.all([gql(ativa, concluir, conclusao), gql(ativa, concluir, conclusao)])
  assert.equal(finais[0].data?.concluirSessao.estado, 'CONCLUIDA', JSON.stringify(finais[0].errors))
  assert.deepEqual(finais[0].data, finais[1].data)
  assert.ok(finais[0].data.concluirSessao.duracaoSegundos >= 0)

  const dados = {
    consentimento: true,
    chave: randomUUID(),
    ativa: { id: randomUUID(), treinoId: 2, inicio: new Date(Date.now() - 30_000).toISOString(), posicoes: [0] },
    historico: [
      { id: 'n:1001', treinoId: 99, nome: 'Legado', termino: new Date().toISOString(), concluidos: 3, total: 3 },
      { id: 'n:1002', nome: 'Duração zero', termino: new Date().toISOString(), duracaoMs: 0, concluidos: 3, total: 3 },
    ],
  }
  const importacao = '/api/v1/importacoes/locais'
  assert.equal((await solicitar(importacao + '/previa', { token: ativa.token, dados: { ...dados, chave: undefined } })).status, 201)
  const recibo = await solicitar(importacao, { token: ativa.token, dados })
  assert.equal(recibo.status, 201, JSON.stringify(recibo.corpo))
  assert.equal(recibo.corpo.resultado.ativa.estado, 'importado')
  const sessaoImportada = await gql(ativa, '{ sessaoAtiva { id treinoId posicoesConcluidas } }')
  assert.deepEqual(sessaoImportada.data?.sessaoAtiva, {
    id: recibo.corpo.resultado.ativa.sessaoId,
    treinoId: '2',
    posicoesConcluidas: [0],
  })
  const retry = await solicitar(importacao, { token: ativa.token, dados })
  assert.deepEqual(recibo.corpo, retry.corpo)
  assert.equal((await solicitar(importacao + '/' + recibo.corpo.id, segunda)).status, 404)

  const consulta = 'query($after: String) { historico(periodo: COMPLETO, fuso: "America/Sao_Paulo", first: 1, after: $after) { cursor temProximaPagina itens { nome treinoId duracaoSegundos } } }'
  let after = null
  const itens = []
  for (let pagina = 0; pagina < 3; pagina += 1) {
    const resultado = await gql(ativa, consulta, { after })
    const historico = resultado.data?.historico
    assert.ok(historico, JSON.stringify(resultado.errors))
    itens.push(...historico.itens)
    after = historico.cursor
  }
  assert.equal(itens.length, 3)
  assert.equal(itens.find(({ nome }) => nome === 'Legado').duracaoSegundos, null)
  assert.equal(itens.find(({ nome }) => nome === 'Legado').treinoId, '99')
  assert.equal(itens.find(({ nome }) => nome === 'Duração zero').duracaoSegundos, 0)
  assert.deepEqual((await gql(segunda, consulta)).data.historico.itens, [])
  const progresso = await gql(ativa, '{ progressoSemanal(fuso: "Pacific/Auckland") { meta dias { data } resumo { sessoesSemDuracao } } }')
  assert.equal(progresso.data?.progressoSemanal.meta, 3, JSON.stringify(progresso.errors))
  assert.equal(progresso.data.progressoSemanal.dias.length, 7)

  async function medir(nome, operacao) {
    for (let indice = 0; indice < 3; indice += 1) {
      await operacao()
    }

    const amostras = []
    for (let indice = 0; indice < 20; indice += 1) {
      const inicio = performance.now()
      await operacao()
      amostras.push(performance.now() - inicio)
    }

    amostras.sort((a, b) => a - b)
    return {
      operacao: nome,
      amostras: amostras.length,
      medianaMs: Number(amostras[Math.floor(amostras.length * 0.5)].toFixed(2)),
      p95Ms: Number(amostras[Math.ceil(amostras.length * 0.95) - 1].toFixed(2)),
    }
  }

  const desempenho = await Promise.all([
    medir('REST status', async () => {
      const resposta = await solicitar('/api/status')
      assert.equal(resposta.status, 200)
    }),
    medir('GraphQL catálogo autenticado', async () => {
      const resposta = await gql(ativa, '{ treinos { id nome } }')
      assert.ok(resposta.data?.treinos)
    }),
    medir('GraphQL progresso semanal autenticado', async () => {
      const resposta = await gql(ativa, '{ progressoSemanal(fuso: "America/Sao_Paulo") { meta percentual } }')
      assert.ok(resposta.data?.progressoSemanal)
    }),
  ])
  t.diagnostic('Desempenho exploratório em loopback, cluster PostgreSQL efêmero, 3 aquecimentos + 20 chamadas sequenciais: ' + JSON.stringify(desempenho))

  const socket = io(base, { path: '/realtime', transports: ['websocket'], auth: { token: ativa.token }, extraHeaders: { Origin: origem }, autoConnect: false })
  t.after(() => socket.disconnect())
  const conectado = once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
  socket.connect()
  await conectado
  socket.disconnect()
  const reconectado = once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
  socket.connect()
  await reconectado
  const logout = await solicitar('/api/v1/auth/logout', {
    metodo: 'POST',
    token: ativa.token,
    headers: { ...csrf, Cookie: segunda.cookie },
  })
  assert.equal(logout.status, 204)
  assert.equal(logout.headers.get('set-cookie'), null)
  assert.equal((await solicitar('/api/v1/usuarios/me', ativa)).status, 401)
  assert.equal((await solicitar('/api/v1/usuarios/me', segunda)).status, 200)

  const outroToken = await renovar(segunda)
  assert.equal((await auth('renovar', undefined, segunda.cookie)).status, 401)
  assert.equal((await solicitar('/api/v1/usuarios/me', outroToken)).status, 401)
})
