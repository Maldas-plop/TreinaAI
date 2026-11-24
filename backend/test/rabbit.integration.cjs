
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const { connect: tcp, createServer } = require('node:net')
const { setTimeout: esperar } = require('node:timers/promises')
const { test } = require('node:test')
const { io } = require('socket.io-client')
const { connect: amqp } = require('amqplib')
const { aguardar } = require('./chrome.cjs')

test('RabbitMQ real: publicação adiada, recuperação e consumo idempotente', {
  skip: !process.env.AMQP_URL,
}, async (t) => {
  const urlBroker = new URL(process.env.AMQP_URL)
  assert.equal(urlBroker.protocol, 'amqp:')
  assert.equal(urlBroker.pathname, '/treinaai_test', 'Use um vhost dedicado para o teste.')
  let bloquear = true
  const proxy = createServer((cliente) => {
    if (bloquear) {
      cliente.destroy()
      return
    }

    const upstream = tcp(Number(urlBroker.port || '5672'), urlBroker.hostname)
    cliente.pipe(upstream).pipe(cliente)
    const encerrar = () => {
      cliente.destroy()
      upstream.destroy()
    }
    cliente.once('error', encerrar)
    upstream.once('error', encerrar)
    cliente.once('close', encerrar)
    upstream.once('close', encerrar)
  })
  await new Promise((resolver) => proxy.listen(0, '127.0.0.1', resolver))
  const urlProxy = new URL(urlBroker)
  urlProxy.hostname = '127.0.0.1'
  urlProxy.port = proxy.address().port
  process.env.AMQP_URL = urlProxy.toString()

  const { criarAplicacao } = require('../dist/main')
  const { Database } = require('../dist/database/database')
  const app = await criarAplicacao()
  t.after(async () => {
    await app.close()
    await new Promise((resolver) => proxy.close(resolver))
  })
  await app.listen(0, '127.0.0.1')
  const base = await app.getUrl()
  const db = app.get(Database)
  const origem = 'http://localhost:5173'

  const email = randomUUID() + '@example.test'
  const senha = 'Senha dedicada ao teste 2026!'
  async function criarConta() {
    let resposta
    for (const acao of ['cadastro', 'login']) {
      resposta = await fetch(base + '/api/v1/auth/' + acao, {
        method: 'POST',
        headers: { Origin: origem, 'X-Treina-CSRF': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, senha }),
      })
      assert.equal(resposta.status, acao === 'login' ? 200 : 201)
    }
    return resposta.json()
  }
  const conta = await criarConta()
  const socket = io(base, {
    path: '/realtime',
    transports: ['websocket'],
    extraHeaders: { Origin: origem },
    auth: { token: conta.token },
    autoConnect: false,
  })
  t.after(() => socket.disconnect())
  const conectado = once(socket, 'connect', { signal: AbortSignal.timeout(6000) })
  socket.connect()
  await conectado

  const entrada = 'mutation($input: IniciarSessaoInput!) { iniciarSessao(input: $input) { id } }'
  const criar = await fetch(base + '/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + conta.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: entrada, variables: { input: { treinoId: 1, clienteSessaoId: randomUUID() } } }),
  })
  const { data } = await criar.json()
  assert.ok(data?.iniciarSessao.id)
  const sessaoId = data.iniciarSessao.id
  const pendente = await db.query('SELECT id, publicado_em FROM outbox_eventos WHERE recurso_id = $1', [sessaoId])
  assert.equal(pendente.rows[0].publicado_em, null)

  const recebido = once(socket, 'sessao.atualizada', { signal: AbortSignal.timeout(12_000) })
  bloquear = false
  const [evento] = await recebido
  assert.equal(evento.recursoId, sessaoId)
  assert.equal(evento.eventId, pendente.rows[0].id)
  await aguardar(async () => {
    const resultado = await db.query('SELECT publicado_em, entregue_em FROM outbox_eventos WHERE id = $1', [evento.eventId])
    return resultado.rows[0]?.publicado_em && resultado.rows[0]?.entregue_em
  }, 'outbox publicada e entregue')

  let duplicatas = 0
  socket.on('sessao.atualizada', () => { duplicatas += 1 })
  const conexao = await amqp(urlBroker.toString())
  try {
    const canal = await conexao.createConfirmChannel()
    canal.publish('treinaai.events', 'treino.sessao.atualizada.v1', Buffer.from(JSON.stringify({ eventId: evento.eventId })))
    await canal.waitForConfirms()
    await esperar(700)
    assert.equal(duplicatas, 0)
  } finally {
    await conexao.close()
  }
})
