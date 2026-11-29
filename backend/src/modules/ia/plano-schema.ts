import { BadRequestException } from '@nestjs/common'
import { exerciciosCompativeis, porCodigo, type GrupoMuscular } from './exercicios-seguros'
import type { DiaPlanoModelo, FaseCiclo, PerfilTreino, PlanoModelo } from './contratos'

export const faixasDeExercicios: Record<number, { minimo: number; maximo: number }> = {
  15: { minimo: 2, maximo: 3 },
  30: { minimo: 3, maximo: 5 },
  45: { minimo: 5, maximo: 6 },
  60: { minimo: 5, maximo: 8 },
  90: { minimo: 6, maximo: 9 },
}

const grupos: GrupoMuscular[] = [
  'peitoral', 'costas', 'biceps', 'triceps', 'ombros', 'antebracos', 'quadriceps',
  'posteriores_coxa', 'gluteos', 'panturrilhas', 'abdomen', 'mobilidade', 'cardiovascular',
]

const padroesCiclo = ['linear', 'ondulatoria', 'autorregulada'] as const

export const planoJsonSchema = {
  type: 'object',
  properties: {
    nome: { type: 'string' },
    duracaoSemanas: { type: 'integer' },
    periodizacao: { type: 'string' },
    objetivoCiclo: { type: 'string' },

    fases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          semanaInicial: { type: 'integer' },
          semanaFinal: { type: 'integer' },
          objetivo: { type: 'string' },
          estrategia: { type: 'string' },
          recuperacao: { type: 'boolean' },
        },
        required: [
          'semanaInicial',
          'semanaFinal',
          'objetivo',
          'estrategia',
          'recuperacao',
        ],
      },
    },

    justificativaFrequencia: { type: 'string' },

    semana: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          diaSemana: { type: 'integer' },
          local: { type: 'string' },
          titulo: { type: 'string' },
          foco: { type: 'string' },

          gruposMusculares: {
            type: 'array',
            items: { type: 'string' },
          },

          estimativaMinutos: { type: 'integer' },
          aquecimento: { type: 'string' },
          volumeReduzidoJustificativa: { type: 'string' },

          exercicios: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                codigo: { type: 'string' },
                series: { type: 'integer' },
                repeticoesMin: { type: ['integer', 'null'] },
                repeticoesMax: { type: ['integer', 'null'] },
                duracaoSegundos: { type: ['integer', 'null'] },
                descansoSegundos: { type: 'integer' },
                rpeAlvo: { type: ['number', 'null'] },
                rirAlvo: { type: ['integer', 'null'] },
              },
              required: [
                'codigo',
                'series',
                'repeticoesMin',
                'repeticoesMax',
                'duracaoSegundos',
                'descansoSegundos',
                'rpeAlvo',
                'rirAlvo',
              ],
            },
          },
        },
        required: [
  'diaSemana',
  'local',
  'titulo',
  'foco',
  'gruposMusculares',
  'estimativaMinutos',
  'aquecimento',
  'volumeReduzidoJustificativa',
  'exercicios',
],
      },
    },
  },

 required: [
  'nome',
  'duracaoSemanas',
  'periodizacao',
  'objetivoCiclo',
  'justificativaFrequencia',
  'fases',
  'semana',
],
} as const

function objeto(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new BadRequestException('O modelo retornou um objeto em formato inválido.')
  }
  return valor as Record<string, unknown>
}

function inteiro(valor: unknown, minimo: number, maximo: number) {
  return Number.isInteger(valor) && Number(valor) >= minimo && Number(valor) <= maximo
}

function locaisPermitidos(perfil: PerfilTreino) {
  if (perfil.localTreino === 'ambos') return ['casa', 'academia']
  return [perfil.localTreino]
}

function validarDose(valor: unknown, perfil: PerfilTreino, local: string) {
  const dose = objeto(valor)
  const exercicio = typeof dose.codigo === 'string' ? porCodigo.get(dose.codigo) : undefined
  if (!exercicio) throw new BadRequestException('O plano contém um código de exercício desconhecido.')
  if (!exercicioCompativel(exercicio.codigo, local, perfil)) {
    throw new BadRequestException('O exercício exige local, nível ou equipamento não informado no Perfil.')
  }

  const repeticoesMin = dose.repeticoesMin
  const repeticoesMax = dose.repeticoesMax
  const duracao = dose.duracaoSegundos
  if (exercicio.tipoExecucao === 'repeticoes') {
    if (!inteiro(repeticoesMin, 5, 20) || !inteiro(repeticoesMax, Number(repeticoesMin), 20) || duracao !== null) {
      throw new BadRequestException('A faixa de repetições não corresponde ao exercício.')
    }
  } else if (repeticoesMin !== null || repeticoesMax !== null || !inteiro(duracao, 20, 600)) {
    throw new BadRequestException('A duração não corresponde ao tipo de execução do exercício.')
  }

  const seriesMaximas = perfil.nivel === 'iniciante' ? 3 : 4
  const descansoMaximo = exercicio.modalidade === 'cardiovascular' ? 120 : 240
  if (!inteiro(dose.series, 1, seriesMaximas)
    || !inteiro(dose.descansoSegundos, 0, descansoMaximo)) {
    throw new BadRequestException('Séries ou descanso excedem os limites do perfil.')
  }
  const rpeValido = dose.rpeAlvo === null
    || (typeof dose.rpeAlvo === 'number' && dose.rpeAlvo >= 5 && dose.rpeAlvo <= 8)
  const rirValido = dose.rirAlvo === null || inteiro(dose.rirAlvo, 2, 5)
  if (!rpeValido || !rirValido || (dose.rpeAlvo === null) === (dose.rirAlvo === null)) {
    throw new BadRequestException('Informe RPE ou RIR moderado e preserve repetições em reserva.')
  }

  return {
    codigo: exercicio.codigo,
    series: Number(dose.series),
    repeticoesMin: repeticoesMin === null ? null : Number(repeticoesMin),
    repeticoesMax: repeticoesMax === null ? null : Number(repeticoesMax),
    duracaoSegundos: duracao === null ? null : Number(duracao),
    descansoSegundos: Number(dose.descansoSegundos),
    rpeAlvo: dose.rpeAlvo === null ? null : Number(dose.rpeAlvo),
    rirAlvo: dose.rirAlvo === null ? null : Number(dose.rirAlvo),
  }
}

function exercicioCompativel(codigo: string, local: string, perfil: PerfilTreino) {
  return exerciciosCompativeis(local, perfil.equipamentos, perfil.nivel ?? '')
    .some((exercicio) => exercicio.codigo === codigo)
}

export function estimarDuracaoMinutos(dia: Pick<DiaPlanoModelo, 'aquecimento' | 'exercicios'>) {
  const aquecimentoMinutos = 5
  const transicaoMinutos = Math.max(0, dia.exercicios.length - 1) * 0.75
  const esforcoESeries = dia.exercicios.reduce((total, exercicio) => {
    const segundosExecucao = exercicio.duracaoSegundos
      ?? ((exercicio.repeticoesMax ?? 8) * 3)
    const descanso = exercicio.descansoSegundos * Math.max(0, exercicio.series - 1)
    return total + segundosExecucao * exercicio.series + descanso
  }, 0)
  return Math.ceil(aquecimentoMinutos + transicaoMinutos + esforcoESeries / 60)
}

function validarDia(valor: unknown, perfil: PerfilTreino): DiaPlanoModelo {
  const dia = objeto(valor)
  if (!inteiro(dia.diaSemana, 1, 7)) {
    throw new BadRequestException('O dia de treino retornado é inválido.')
  }
  if (!locaisPermitidos(perfil).includes(String(dia.local))) {
    throw new BadRequestException('O local da sessão não corresponde às preferências do Perfil.')
  }
  if (typeof dia.titulo !== 'string' || dia.titulo.trim().length < 3 || dia.titulo.length > 80) {
    throw new BadRequestException('O título de treino retornado é inválido.')
  }
  if (typeof dia.foco !== 'string' || dia.foco.trim().length < 3 || dia.foco.length > 60) {
    throw new BadRequestException('O foco de treino retornado é inválido.')
  }
  if (!Array.isArray(dia.gruposMusculares) || dia.gruposMusculares.length === 0
    || dia.gruposMusculares.some((grupo) => !grupos.includes(grupo as GrupoMuscular))) {
    throw new BadRequestException('O grupo muscular da sessão é inválido.')
  }
  if (typeof dia.aquecimento !== 'string' || dia.aquecimento.trim().length < 12 || dia.aquecimento.length > 300) {
    throw new BadRequestException('O aquecimento precisa conter uma orientação breve.')
  }
  if (!Array.isArray(dia.exercicios)) {
    throw new BadRequestException('A sessão não contém uma lista de exercícios.')
  }

  const faixa = faixasDeExercicios[perfil.tempoTreino ?? 30]
  if (dia.exercicios.length < 1 || dia.exercicios.length > faixa.maximo) {
    throw new BadRequestException('A quantidade de exercícios excede a faixa de tempo da sessão.')
  }
  if (dia.exercicios.length < faixa.minimo
    && (typeof dia.volumeReduzidoJustificativa !== 'string' || dia.volumeReduzidoJustificativa.trim().length < 20)) {
    throw new BadRequestException('Uma sessão abaixo da faixa de referência exige justificativa de volume.')
  }

  const exercicios = dia.exercicios.map((item) => validarDose(item, perfil, String(dia.local)))
  if (new Set(exercicios.map((item) => item.codigo)).size !== exercicios.length) {
    throw new BadRequestException('A sessão repetiu um exercício.')
  }

  const plano = {
    aquecimento: dia.aquecimento.trim(),
    exercicios,
  } as Pick<DiaPlanoModelo, 'aquecimento' | 'exercicios'>
  const estimativaCalculada = estimarDuracaoMinutos(plano as DiaPlanoModelo)
  if (!inteiro(dia.estimativaMinutos, estimativaCalculada, perfil.tempoTreino ?? 0)) {
    throw new BadRequestException('A estimativa de duração é incompatível com aquecimento, séries, execução e descansos.')
  }

  return {
    diaSemana: Number(dia.diaSemana),
    local: dia.local as DiaPlanoModelo['local'],
    titulo: dia.titulo.trim(),
    foco: dia.foco.trim(),
    gruposMusculares: [...new Set(dia.gruposMusculares as GrupoMuscular[])],
    estimativaMinutos: Number(dia.estimativaMinutos),
    aquecimento: dia.aquecimento.trim(),
    exercicios,
  }
}

function validarFases(valor: unknown, semanas: number): FaseCiclo[] {
  if (!Array.isArray(valor) || valor.length < 2 || valor.length > 4) {
    throw new BadRequestException('O ciclo deve conter de duas a quatro fases.')
  }
  const fases = valor.map((item) => {
    const fase = objeto(item)
    if (typeof fase.objetivo !== 'string' || fase.objetivo.trim().length < 8 || fase.objetivo.length > 180
      || typeof fase.estrategia !== 'string' || fase.estrategia.trim().length < 8 || fase.estrategia.length > 240
      || typeof fase.recuperacao !== 'boolean') {
      throw new BadRequestException('A fase do ciclo está incompleta.')
    }
    if (!inteiro(fase.semanaInicial, 1, semanas) || !inteiro(fase.semanaFinal, 1, semanas)
      || Number(fase.semanaFinal) < Number(fase.semanaInicial)) {
      throw new BadRequestException('As semanas da fase estão fora do ciclo.')
    }
    return {
      semanaInicial: Number(fase.semanaInicial),
      semanaFinal: Number(fase.semanaFinal),
      objetivo: fase.objetivo.trim(),
      estrategia: fase.estrategia.trim(),
      recuperacao: fase.recuperacao,
    }
  })

  fases.sort((a, b) => a.semanaInicial - b.semanaInicial)
  if (fases[0].semanaInicial !== 1 || fases.at(-1)!.semanaFinal !== semanas
    || fases.some((fase, indice) => indice > 0 && fase.semanaInicial !== fases[indice - 1].semanaFinal + 1)) {
    throw new BadRequestException('As fases precisam cobrir o ciclo sem lacunas ou sobreposições.')
  }
  return fases
}

function validarRecuperacao(dias: DiaPlanoModelo[]) {
  for (const dia of dias) {
    for (const outro of dias) {
      if (dia.diaSemana >= outro.diaSemana) continue
      const distancia = outro.diaSemana - dia.diaSemana
      if (distancia <= 1 && dia.gruposMusculares.some((grupo) => outro.gruposMusculares.includes(grupo))) {
        throw new BadRequestException('Sessões em dias consecutivos não podem repetir os mesmos grupos musculares.')
      }
    }
  }
}

export function validarPlano(valor: unknown, perfil: PerfilTreino, semanasPedidas: number): PlanoModelo {
  const plano = objeto(valor)
  if (typeof plano.nome !== 'string' || plano.nome.trim().length < 3 || plano.nome.length > 80) {
    throw new BadRequestException('O nome do plano retornado é inválido.')
  }
  if (![4, 8, 12].includes(Number(plano.duracaoSemanas)) || Number(plano.duracaoSemanas) !== semanasPedidas) {
    throw new BadRequestException('A duração do ciclo difere da opção solicitada.')
  }
  if (typeof plano.periodizacao !== 'string' || !padroesCiclo.includes(plano.periodizacao as PlanoModelo['periodizacao'])) {
    throw new BadRequestException('A estratégia de periodização é inválida.')
  }
  if (typeof plano.objetivoCiclo !== 'string' || plano.objetivoCiclo.trim().length < 8 || plano.objetivoCiclo.length > 240) {
    throw new BadRequestException('O objetivo do ciclo está incompleto.')
  }
  const fases = validarFases(plano.fases, semanasPedidas)
  if (!Array.isArray(plano.semana) || plano.semana.length < 1 || plano.semana.length > Math.min(perfil.diasTreino ?? 1, 7)) {
    throw new BadRequestException('A frequência semanal excede a disponibilidade do Perfil.')
  }
  if (plano.semana.length < (perfil.diasTreino ?? 1)
    && (typeof plano.justificativaFrequencia !== 'string' || plano.justificativaFrequencia.trim().length < 20)) {
    throw new BadRequestException('Uma frequência reduzida exige justificativa de recuperação ou individualização.')
  }

  const semana = plano.semana.map((dia) => validarDia(dia, perfil))
  if (new Set(semana.map((dia) => dia.diaSemana)).size !== semana.length) {
    throw new BadRequestException('O plano repetiu um dia da semana.')
  }
  validarRecuperacao(semana)

  return {
    nome: plano.nome.trim(),
    duracaoSemanas: Number(plano.duracaoSemanas) as 4 | 8 | 12,
    periodizacao: plano.periodizacao as PlanoModelo['periodizacao'],
    objetivoCiclo: plano.objetivoCiclo.trim(),
    fases,
    semana: semana.sort((a, b) => a.diaSemana - b.diaSemana),
  }
}
