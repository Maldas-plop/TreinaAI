const assert = require('node:assert/strict')
const { test } = require('node:test')
const { consultarEuropePmc } = require('../dist/modules/ia/literatura.service')
const { construirContextoEntrada } = require('../dist/modules/ia/gemini.service')
const { recomendarProgressao } = require('../dist/modules/ia/ciclos.service')
const { exerciciosSeguros } = require('../dist/modules/ia/exercicios-seguros')
const { estimarDuracaoMinutos, validarPlano } = require('../dist/modules/ia/plano-schema')

function criarPerfil(alteracoes = {}) {
  return {
    idade: 35,
    objetivo: 'saude',
    nivel: 'iniciante',
    localTreino: 'casa',
    diasTreino: 3,
    tempoTreino: 30,
    equipamentos: [],
    limitacoes: null,
    versao: 1,
    ...alteracoes,
  }
}

function exercicio(codigo, grupo, dados = {}) {
  return {
    codigo,
    series: 2,
    repeticoesMin: 8,
    repeticoesMax: 10,
    duracaoSegundos: null,
    descansoSegundos: 60,
    rpeAlvo: 6,
    rirAlvo: null,
    ...dados,
  }
}

function dia(diaSemana, local = 'casa', alteracoes = {}) {
  const exercicios = [
    exercicio('flexao_parede'),
    exercicio('agachamento_corporal'),
    exercicio('ponte_gluteos'),
  ]
  const aquecimento = 'Movimento leve e confortável antes da sessão.'
  return {
    diaSemana,
    local,
    titulo: 'Sessão de corpo inteiro',
    foco: 'corpo inteiro',
    gruposMusculares: ['peitoral', 'quadriceps', 'gluteos'],
    estimativaMinutos: estimarDuracaoMinutos({ aquecimento, exercicios }),
    aquecimento,
    exercicios,
    ...alteracoes,
  }
}

function criarPlano(alteracoes = {}) {
  return {
    nome: 'Ciclo inicial de atividade',
    duracaoSemanas: 4,
    periodizacao: 'autorregulada',
    objetivoCiclo: 'Construir consistência e técnica com esforço moderado.',
    fases: [
      { semanaInicial: 1, semanaFinal: 3, objetivo: 'Aprender a rotina e consolidar a técnica.', estrategia: 'Manter a carga confortável e registrar a percepção de esforço.', recuperacao: false },
      { semanaInicial: 4, semanaFinal: 4, objetivo: 'Reduzir o estímulo e revisar a recuperação.', estrategia: 'Usar menos séries e avaliar a consistência do ciclo.', recuperacao: true },
    ],
    semana: [dia(1), dia(4), dia(6)],
    ...alteracoes,
  }
}

test('catálogo possui cerca de cem movimentos tipados, classificados e com orientação preventiva', () => {
  assert.equal(exerciciosSeguros.length, 103)
  assert.equal(new Set(exerciciosSeguros.map((item) => item.codigo)).size, exerciciosSeguros.length)
  for (const item of exerciciosSeguros) {
    assert.ok(item.grupoPrincipal)
    assert.ok(item.padrao)
    assert.ok(item.locais.length > 0)
    assert.ok(item.niveis.length > 0)
    assert.ok(item.modalidade)
    assert.ok(item.tipoExecucao)
    assert.ok(item.instrucoes.length > 20)
    assert.ok(item.preventivas.length > 20)
  }
})

test('personaliza casa sem equipamento, casa equipada, academia e ar livre', () => {
  const casaSemEquipamento = construirContextoEntrada(criarPerfil(), [], 4)
  assert.ok(casaSemEquipamento.catalogo.some((item) => item.codigo === 'flexao_parede'))
  assert.equal(casaSemEquipamento.catalogo.some((item) => item.equipamentos.includes('halteres')), false)

  const casaComHalter = construirContextoEntrada(criarPerfil({ equipamentos: ['halteres'] }), [], 4)
  assert.ok(casaComHalter.catalogo.some((item) => item.codigo === 'agachamento_halter'))

  const academia = construirContextoEntrada(criarPerfil({
    localTreino: 'academia',
    nivel: 'intermediario',
    equipamentos: ['barra', 'anilhas', 'banco', 'polia', 'aparelhos'],
  }), [], 4)
  assert.ok(academia.catalogo.some((item) => item.codigo === 'supino_reto_barra'))
  assert.ok(academia.catalogo.some((item) => item.codigo === 'cadeira_extensora'))

  const arLivre = construirContextoEntrada(criarPerfil({ localTreino: 'ar_livre', tempoTreino: 15 }), [], 4)
  assert.ok(arLivre.catalogo.some((item) => item.codigo === 'caminhada'))
})

test('valida ciclos de quatro, oito e doze semanas e microciclo misto', () => {
  for (const semanas of [4, 8, 12]) {
    const plano = criarPlano({
      duracaoSemanas: semanas,
      fases: [
        { semanaInicial: 1, semanaFinal: semanas - 1, objetivo: 'Desenvolver consistência e técnica.', estrategia: 'Ajustar o estímulo gradualmente segundo o esforço.', recuperacao: false },
        { semanaInicial: semanas, semanaFinal: semanas, objetivo: 'Consolidar a recuperação do ciclo.', estrategia: 'Reduzir séries e reavaliar os registros disponíveis.', recuperacao: true },
      ],
    })
    assert.equal(validarPlano(plano, criarPerfil(), semanas).duracaoSemanas, semanas)
  }

  const perfilMisto = criarPerfil({
    localTreino: 'ambos',
    equipamentos: ['halteres', 'barra', 'anilhas', 'banco'],
  })
  const misto = criarPlano()
  misto.semana[1].local = 'academia'
  assert.equal(validarPlano(misto, perfilMisto, 4).semana[1].local, 'academia')
})

test('valida volume adaptativo, dose por modalidade e duração calculada', () => {
  const curta = criarPerfil({ tempoTreino: 15, diasTreino: 2 })
  const planoCurto = criarPlano({
    justificativaFrequencia: 'A rotina foi reduzida para permitir adaptação e recuperação inicial.',
    semana: [dia(1, 'casa', {
      volumeReduzidoJustificativa: 'A sessão curta prioriza poucos movimentos e técnica controlada.',
      exercicios: [
        exercicio('agachamento_corporal'),
        exercicio('flexao_parede'),
      ],
    })],
  })
  assert.equal(validarPlano(planoCurto, curta, 4).semana[0].exercicios.length, 2)

  const cardio = dia(1, 'ar_livre', {
    exercicios: [
      exercicio('caminhada', 'cardio', { repeticoesMin: null, repeticoesMax: null, duracaoSegundos: 60, descansoSegundos: 0, rirAlvo: null }),
      exercicio('marcha_estacionaria', 'cardio', { repeticoesMin: null, repeticoesMax: null, duracaoSegundos: 30, descansoSegundos: 0, rirAlvo: null }),
    ],
  })
  cardio.gruposMusculares = ['cardiovascular']
  cardio.estimativaMinutos = estimarDuracaoMinutos(cardio)
  assert.equal(validarPlano(criarPlano({
    justificativaFrequencia: 'A sessão aeróbica cobre a disponibilidade curta sem acumular fadiga.',
    semana: [cardio],
  }), criarPerfil({ localTreino: 'ar_livre', tempoTreino: 15, diasTreino: 2 }), 4).semana[0].local, 'ar_livre')
})

test('rejeita equipamento incompatível, exercício duplicado, tempo subestimado e baixa recuperação', () => {
  const perfil = criarPerfil()
  const equipamentoIncompativel = criarPlano()
  equipamentoIncompativel.semana[0].exercicios[0].codigo = 'agachamento_halter'
  assert.throws(() => validarPlano(equipamentoIncompativel, perfil, 4), /local, nível ou equipamento/)

  const duplicado = criarPlano()
  duplicado.semana[0].exercicios[1].codigo = duplicado.semana[0].exercicios[0].codigo
  assert.throws(() => validarPlano(duplicado, perfil, 4), /repetiu um exercício/)

  const tempoFalso = criarPlano()
  tempoFalso.semana[0].estimativaMinutos = 5
  assert.throws(() => validarPlano(tempoFalso, perfil, 4), /duração é incompatível/)

  const recuperacaoInsuficiente = criarPlano()
  recuperacaoInsuficiente.semana[1].diaSemana = 2
  recuperacaoInsuficiente.semana[1].gruposMusculares = ['peitoral']
  assert.throws(() => validarPlano(recuperacaoInsuficiente, perfil, 4), /dias consecutivos/)
})

test('progressão determinística considera dor, recuperação, consistência e dados ausentes', () => {
  const base = {
    codigo: 'agachamento_corporal',
    repeticoesAlvo: 10,
    repeticoesRealizadas: 10,
    cargaKg: null,
    rpe: 6,
    rir: 4,
    dificuldade: 2,
    concluida: true,
    dor: false,
    recuperacao: 4,
  }
  const datas = ['2026-11-10T10:00:00Z', '2026-11-17T10:00:00Z']
  assert.equal(recomendarProgressao(datas.map((sessaoEm) => ({ ...base, sessaoEm })))[0].acao, 'progredir')
  assert.equal(recomendarProgressao(datas.map((sessaoEm) => ({ ...base, sessaoEm, dor: true })))[0].acao, 'avaliacao_profissional')
  assert.equal(recomendarProgressao(datas.map((sessaoEm) => ({ ...base, sessaoEm, recuperacao: 1 })))[0].acao, 'reduzir')
  assert.equal(recomendarProgressao([{ ...base, sessaoEm: datas[1] }])[0].acao, 'manter')
})

test('o contexto de IA minimiza dados e inclui memória agregada sem sinais médicos', () => {
  const contexto = construirContextoEntrada({
    ...criarPerfil(),
    nome: 'Usuária de teste',
    email: 'privado@example.test',
    pesoKg: 72,
    identificador: 'uuid-de-teste',
    limitacoes: 'dado que não pode ser enviado',
  }, [], 8, {
    sessoesRecentes: 3,
    aderencia: 0.8,
    cargaRegistrada: true,
    mediaEsforco: 6.5,
    mediaRecuperacao: 4,
    alertasDor: 2,
    movimentos: [],
  })
  const serializado = JSON.stringify(contexto)

  assert.equal(contexto.faixaEtaria, '30 a 59 anos')
  assert.equal(contexto.diasDisponiveis, 3)
  assert.equal(contexto.cicloSolicitadoSemanas, 8)
  assert.equal(serializado.includes('privado@example.test'), false)
  assert.equal(serializado.includes('Usuária de teste'), false)
  assert.equal(serializado.includes('uuid-de-teste'), false)
  assert.equal(serializado.includes('72'), false)
  assert.equal(serializado.includes('não pode ser enviado'), false)
  assert.equal(serializado.includes('alertasDor'), false)
})

test('Europe PMC mapeia metadados, resumo e disponibilidade sem inventar referências', async () => {
  let requisicao
  const buscar = async (url, opcoes) => {
    requisicao = { url: String(url), opcoes }
    return new Response(JSON.stringify({
      resultList: {
        result: [{
          source: 'MED',
          id: 'fixture-1',
          pmid: 'fixture-1',
          pmcid: 'PMC-fixture',
          doi: null,
          title: 'Título de fixture automatizado',
          authorString: 'Autores de teste',
          pubYear: '2024',
          abstractText: '  Resumo de fixture com   espaços. ',
          isOpenAccess: 'Y',
          pubTypeList: { pubType: ['Systematic Review'] },
        }],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  const fontes = await consultarEuropePmc(
    'TITLE_ABS:fixture',
    buscar,
    'https://www.ebi.ac.uk/europepmc/webservices/rest',
  )
  assert.equal(new URL(requisicao.url).searchParams.get('resultType'), 'core')
  assert.equal(fontes[0].tipo, 'Revisão sistemática')
  assert.equal(fontes[0].resumo, 'Resumo de fixture com espaços.')
  assert.equal(fontes[0].artigoIntegralDisponivel, true)
  assert.equal(fontes[0].url, 'https://europepmc.org/article/MED/fixture-1')
  assert.match(requisicao.opcoes.headers['User-Agent'], /TreinaAi/)
})

test('falha da API científica não apresenta referências simuladas', async () => {
  await assert.rejects(
    consultarEuropePmc(
      'TITLE_ABS:fixture',
      async () => { throw new Error('falha externa detalhada') },
      'https://www.ebi.ac.uk/europepmc/webservices/rest',
    ),
    (erro) => erro.getStatus() === 503 && !erro.message.includes('detalhada'),
  )
})
