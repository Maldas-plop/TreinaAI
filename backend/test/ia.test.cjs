const assert = require('node:assert/strict')
const { test } = require('node:test')
const { consultarEuropePmc } = require('../dist/modules/ia/literatura.service')
const { construirContextoEntrada } = require('../dist/modules/ia/gemini.service')
const { validarPlano } = require('../dist/modules/ia/plano-schema')

const perfil = {
  idade: 35,
  objetivo: 'saude',
  nivel: 'iniciante',
  localTreino: 'casa',
  diasTreino: 3,
  tempoTreino: 30,
  equipamentos: [],
  limitacoes: null,
  versao: 1,
}

function criarPlano() {
  return {
    nome: 'Semana de movimentos básicos',
    semana: [1, 3, 5].map((diaSemana) => ({
      diaSemana,
      titulo: 'Movimento ' + diaSemana,
      foco: 'corpo_inteiro',
      estimativaMinutos: 25,
      exercicios: [
        { codigo: 'agachamento_corporal', series: 2, repeticoes: 10, duracaoSegundos: null, descansoSegundos: 90 },
        { codigo: 'flexao_parede', series: 2, repeticoes: 10, duracaoSegundos: null, descansoSegundos: 90 },
        { codigo: 'ponte_gluteos', series: 2, repeticoes: 10, duracaoSegundos: null, descansoSegundos: 90 },
      ],
    })),
  }
}

test('valida volume, equipamentos, frequência e estrutura do plano', () => {
  assert.equal(validarPlano(criarPlano(), perfil).semana.length, 3)

  const equipamentoIncompatível = criarPlano()
  equipamentoIncompatível.semana[0].exercicios[0].codigo = 'agachamento_halter'
  assert.throws(() => validarPlano(equipamentoIncompatível, perfil), /equipamento não cadastrado/)

  const volumeElevado = criarPlano()
  volumeElevado.semana[0].exercicios[0].series = 5
  assert.throws(() => validarPlano(volumeElevado, perfil), /volume ou descanso/)

  const frequenciaIncorreta = criarPlano()
  frequenciaIncorreta.semana.pop()
  assert.throws(() => validarPlano(frequenciaIncorreta, perfil), /disponibilidade semanal/)
})

test('o contexto Gemini omite identificadores, nome, peso e limitações', () => {
  const contexto = construirContextoEntrada({
    ...perfil,
    nome: 'Usuária de teste',
    email: 'privado@example.test',
    pesoKg: 72,
    identificador: 'uuid-de-teste',
    limitacoes: 'dado que não pode ser enviado',
  }, [])
  const serializado = JSON.stringify(contexto)

  assert.equal(contexto.faixaEtaria, '30 a 59 anos')
  assert.equal(serializado.includes('privado@example.test'), false)
  assert.equal(serializado.includes('Usuária de teste'), false)
  assert.equal(serializado.includes('uuid-de-teste'), false)
  assert.equal(serializado.includes('72'), false)
  assert.equal(serializado.includes('dado que não pode ser enviado'), false)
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
