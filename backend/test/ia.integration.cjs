const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { test } = require('node:test')
const { Test } = require('@nestjs/testing')
const { Database } = require('../dist/database/database')
const { configurarAplicacao } = require('../dist/main')
const { AppModule } = require('../dist/app.module')
const { GERADOR_MODELO } = require('../dist/modules/ia/gemini.service')
const { LiteraturaService } = require('../dist/modules/ia/literatura.service')

const origem = 'http://localhost:5173'
const senha = 'Senha exclusiva de integração 2026!'

function planoDeTeste() {
  const aquecimento = 'Movimento leve e confortável antes da sessão.'
  const exercicios = [
    { codigo: 'agachamento_corporal', series: 2, repeticoesMin: 8, repeticoesMax: 10, duracaoSegundos: null, descansoSegundos: 60, rpeAlvo: 6, rirAlvo: null },
    { codigo: 'flexao_parede', series: 2, repeticoesMin: 8, repeticoesMax: 10, duracaoSegundos: null, descansoSegundos: 60, rpeAlvo: 6, rirAlvo: null },
    { codigo: 'ponte_gluteos', series: 2, repeticoesMin: 8, repeticoesMax: 10, duracaoSegundos: null, descansoSegundos: 60, rpeAlvo: 6, rirAlvo: null },
  ]
  return {
    nome: 'Plano de teste automatizado',
    duracaoSemanas: 4,
    periodizacao: 'autorregulada',
    objetivoCiclo: 'Consolidar técnica e consistência com esforço moderado.',
    fases: [
      { semanaInicial: 1, semanaFinal: 3, objetivo: 'Consolidar a técnica dos movimentos.', estrategia: 'Manter esforço confortável e observar a execução.', recuperacao: false },
      { semanaInicial: 4, semanaFinal: 4, objetivo: 'Priorizar recuperação e revisão do ciclo.', estrategia: 'Reduzir o estímulo e rever a consistência alcançada.', recuperacao: true },
    ],
    semana: [1, 3, 5].map((diaSemana) => ({
      diaSemana,
      local: 'casa',
      titulo: 'Treino seguro ' + diaSemana,
      foco: 'corpo_inteiro',
      gruposMusculares: ['quadriceps', 'peitoral', 'gluteos'],
      estimativaMinutos: 16,
      aquecimento,
      exercicios,
    })),
  }
}

test('IA: triagem bloqueia risco, plano é privado e entra no histórico existente', async (t) => {
  let geracoes = 0
  const gerador = {
    configurado() {
      return true
    },
    async gerar() {
      geracoes += 1
      return { plano: planoDeTeste(), tokensEntrada: 300, tokensSaida: 900 }
    },
  }
  const literatura = {
    async pesquisar() {
      return [{
        id: 'TEST:fixture',
        titulo: 'Fonte de fixture exclusiva do teste',
        autores: 'Fixture de integração',
        ano: '2026',
        doi: null,
        pmid: null,
        url: 'https://europepmc.org',
        tipo: 'Revisão sistemática',
        resumo: 'Resumo de fixture. Nunca exibido como artigo recuperado em produção.',
        artigoIntegralDisponivel: false,
      }]
    },
  }

  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GERADOR_MODELO)
    .useValue(gerador)
    .overrideProvider(LiteraturaService)
    .useValue(literatura)
    .compile()
  const app = modulo.createNestApplication({ bodyParser: false, logger: false })
  configurarAplicacao(app)
  await app.listen(0, '127.0.0.1')
  t.after(() => app.close())

  const base = await app.getUrl()
  const db = app.get(Database)

  async function solicitar(caminho, { token, metodo = 'GET', dados, headers = {} } = {}) {
    const resposta = await fetch(base + caminho, {
      method: metodo,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(dados ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: dados === undefined ? undefined : JSON.stringify(dados),
    })
    const corpo = resposta.status === 204 ? null : await resposta.json()
    return { resposta, corpo }
  }

  async function criarConta() {
    const email = randomUUID() + '@example.test'
    const headers = { Origin: origem, 'X-Treina-CSRF': '1' }
    const cadastro = await solicitar('/api/v1/auth/cadastro', {
      metodo: 'POST', dados: { email, senha }, headers,
    })
    assert.equal(cadastro.resposta.status, 201)
    const login = await solicitar('/api/v1/auth/login', {
      metodo: 'POST', dados: { email, senha }, headers,
    })
    assert.equal(login.resposta.status, 200)
    return { token: login.corpo.token, email }
  }

  async function prepararPerfil(conta) {
    const perfil = await solicitar('/api/v1/perfil/me', { token: conta.token })
    const atualizado = await solicitar('/api/v1/perfil/me', {
      token: conta.token,
      metodo: 'PATCH',
      headers: { 'If-Match': perfil.resposta.headers.get('etag') },
      dados: {
        nome: 'Perfil de teste',
        idade: 35,
        pesoKg: 72,
        objetivo: 'saude',
        nivel: 'iniciante',
        localTreino: 'casa',
        diasTreino: 3,
        tempoTreino: 30,
        equipamentos: [],
      },
    })
    assert.equal(atualizado.resposta.status, 200)
  }

  async function graphql(conta, query, variables) {
    return solicitar('/graphql', {
      token: conta.token,
      metodo: 'POST',
      dados: { query, variables },
    })
  }

  const owner = await criarConta()
  const other = await criarConta()
  await prepararPerfil(owner)
  await prepararPerfil(other)

  const { rows: [dono] } = await db.query('SELECT id FROM usuarios WHERE email = $1', [owner.email])
  const { rows: [planoLegado] } = await db.query(`
    INSERT INTO planos_personalizados (
      usuario_id, nome, objetivo, modelo, versao_perfil, dados
    )
    VALUES ($1, 'Plano legado', 'saude', 'fixture-anterior', 1, $2::jsonb)
    RETURNING id
  `, [dono.id, JSON.stringify({ nome: 'Plano legado', dias: [], fontes: [] })])

  const triagem = await solicitar('/api/v1/ia/triagem', {
    token: owner.token,
    metodo: 'POST',
    dados: {
      confirmouLeitura: true,
      dorNoPeito: false,
      desmaios: false,
      tonturaImportante: false,
      lesaoAtual: false,
      condicaoDeSaude: false,
      restricaoMedica: false,
    },
  })
  assert.equal(triagem.resposta.status, 201)
  assert.equal(triagem.corpo.liberada, true)

  const gerado = await solicitar('/api/v1/ia/treinos', {
    token: owner.token,
    metodo: 'POST',
    dados: { consentimentoDadosNaoIdentificaveis: true },
  })
  assert.equal(gerado.resposta.status, 201)
  assert.equal(gerado.corpo.dias.length, 3)
  assert.equal(gerado.corpo.fundamentacao, 'limitada')
  assert.equal(gerado.corpo.fontes[0].id, 'TEST:fixture')
  assert.equal(geracoes, 1)

  const planosSalvos = await solicitar('/api/v1/ia/treinos', { token: owner.token })
  const legadoPreservado = planosSalvos.corpo.find((plano) => plano.id === planoLegado.id)
  assert.ok(legadoPreservado)
  assert.equal(legadoPreservado.duracaoSemanas ?? null, null)
  assert.deepEqual(legadoPreservado.dias, [])

  const catalogoOwner = await graphql(owner, '{ treinos { id nome personalizado diaSemana exercicios { nome instrucoes } } }')
  const treinoPrivado = catalogoOwner.corpo.data.treinos.find((treino) => treino.personalizado)
  assert.ok(treinoPrivado)
  assert.ok(treinoPrivado.exercicios[0].instrucoes)

  const catalogoOther = await graphql(other, '{ treinos { id personalizado } }')
  assert.equal(catalogoOther.corpo.data.treinos.some((treino) => treino.id === treinoPrivado.id), false)
  const treinoAlheio = await graphql(other, '{ treino(id: "' + treinoPrivado.id + '") { id } }')
  assert.equal(treinoAlheio.corpo.data.treino, null)

  const inicio = await graphql(owner, `
    mutation($input: IniciarSessaoInput!) {
      iniciarSessao(input: $input) { id revisao treinoId }
    }
  `, { input: { treinoId: Number(treinoPrivado.id), clienteSessaoId: randomUUID() } })
  const sessao = inicio.corpo.data.iniciarSessao
  const atualizar = await graphql(owner, `
    mutation($input: AtualizarExerciciosInput!) {
      atualizarExercicios(input: $input) { revisao }
    }
  `, { input: { sessaoId: sessao.id, revisao: sessao.revisao, posicoes: [0, 1, 2] } })
  assert.equal(atualizar.corpo.data.atualizarExercicios.revisao, 2)

  const desempenho = await solicitar('/api/v1/sessoes/me/' + sessao.id + '/desempenho', {
    token: owner.token,
    metodo: 'POST',
    dados: {
      posicao: 0,
      series: [
        { numero: 1, repeticoesRealizadas: 10, cargaKg: 0, rpe: 6, concluida: true, dor: false },
        { numero: 2, repeticoesRealizadas: 10, cargaKg: 0, rir: 4, concluida: true, dor: false },
      ],
    },
  })
  assert.equal(desempenho.resposta.status, 201, JSON.stringify(desempenho.corpo))
  assert.equal(desempenho.corpo.gravadas, 2)

  const desempenhoAlheio = await solicitar('/api/v1/sessoes/me/' + sessao.id + '/desempenho', {
    token: other.token,
    metodo: 'POST',
    dados: { posicao: 0, series: [{ numero: 1, concluida: true, dor: false }] },
  })
  assert.equal(desempenhoAlheio.resposta.status, 404)

  const concluir = await graphql(owner, `
    mutation($input: ConcluirSessaoInput!) {
      concluirSessao(input: $input) { estado }
    }
  `, { input: { sessaoId: sessao.id, revisao: 2 } })
  assert.equal(concluir.corpo.data.concluirSessao.estado, 'CONCLUIDA')

  const avaliacao = await solicitar('/api/v1/sessoes/me/' + sessao.id + '/avaliacao', {
    token: owner.token,
    metodo: 'POST',
    dados: { avaliacao: 4, recuperacao: 4, dor: false },
  })
  assert.equal(avaliacao.resposta.status, 201, JSON.stringify(avaliacao.corpo))

  const progressoCiclo = await solicitar('/api/v1/ia/treinos/' + gerado.corpo.id + '/progresso', {
    token: owner.token,
  })
  assert.equal(progressoCiclo.resposta.status, 200)
  assert.equal(progressoCiclo.corpo.sessoesRealizadas, 1)

  const relatorioCiclo = await solicitar('/api/v1/ia/treinos/' + gerado.corpo.id + '/relatorio', {
    token: owner.token,
  })
  assert.equal(relatorioCiclo.resposta.status, 200)
  assert.equal(relatorioCiclo.corpo.sessoesRealizadas, 1)
  assert.equal(relatorioCiclo.corpo.exerciciosPrescritos, 3)
  assert.equal(relatorioCiclo.corpo.exerciciosConcluidos, 3)
  assert.equal(relatorioCiclo.corpo.comparacaoPorExercicio[0].seriesConcluidas, 2)

  const historico = await graphql(owner, `
    { historico(periodo: COMPLETO, fuso: "America/Sao_Paulo") { itens { nome } } }
  `)
  assert.ok(historico.corpo.data.historico.itens.some((item) => item.nome === treinoPrivado.nome))

  const risco = await solicitar('/api/v1/ia/triagem', {
    token: other.token,
    metodo: 'POST',
    dados: {
      confirmouLeitura: true,
      dorNoPeito: true,
      desmaios: false,
      tonturaImportante: false,
      lesaoAtual: false,
      condicaoDeSaude: false,
      restricaoMedica: false,
    },
  })
  assert.equal(risco.corpo.liberada, false)
  const bloqueado = await solicitar('/api/v1/ia/treinos', {
    token: other.token,
    metodo: 'POST',
    dados: { consentimentoDadosNaoIdentificaveis: true },
  })
  assert.equal(bloqueado.resposta.status, 403)
  assert.equal(geracoes, 1)

  const repeticaoTriagem = await solicitar('/api/v1/ia/triagem', {
    token: other.token,
    metodo: 'POST',
    dados: {
      confirmouLeitura: true,
      dorNoPeito: false,
      desmaios: false,
      tonturaImportante: false,
      lesaoAtual: false,
      condicaoDeSaude: false,
      restricaoMedica: false,
    },
  })
  assert.equal(repeticaoTriagem.resposta.status, 403)

  const triagemCifrada = await db.query(
    'SELECT dados_cifrados FROM triagens_prontidao WHERE usuario_id = $1',
    [(await solicitar('/api/v1/usuarios/me', { token: other.token })).corpo.id],
  )
  assert.ok(Buffer.isBuffer(triagemCifrada.rows[0].dados_cifrados))
  assert.equal(triagemCifrada.rows[0].dados_cifrados.includes(Buffer.from('dorNoPeito')), false)

  const openapi = await fetch(base + '/docs/openapi.json').then((resposta) => resposta.json())
  assert.ok(openapi.paths['/api/v1/ia/treinos']?.post)
  assert.ok(openapi.paths['/api/v1/perfil/me']?.patch)
})
