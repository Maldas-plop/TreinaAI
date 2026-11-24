import { BadRequestException } from '@nestjs/common'
import { porCodigo } from './exercicios-seguros'
import type { DiaPlanoModelo, PerfilTreino, PlanoModelo } from './contratos'

export const planoJsonSchema = {
  type: 'object',
  properties: {
    nome: { type: 'string' },
    semana: {
      type: 'array',
      minItems: 1,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          diaSemana: { type: 'integer' },
          titulo: { type: 'string' },
          foco: {
            type: 'string',
            enum: ['corpo_inteiro', 'superiores', 'inferiores', 'condicionamento', 'mobilidade'],
          },
          estimativaMinutos: { type: 'integer' },
          exercicios: {
            type: 'array',
            minItems: 3,
            maxItems: 4,
            items: {
              type: 'object',
              properties: {
                codigo: { type: 'string' },
                series: { type: 'integer' },
                repeticoes: { type: ['integer', 'null'] },
                duracaoSegundos: { type: ['integer', 'null'] },
                descansoSegundos: { type: 'integer' },
              },
              required: ['codigo', 'series', 'repeticoes', 'duracaoSegundos', 'descansoSegundos'],
            },
          },
        },
        required: ['diaSemana', 'titulo', 'foco', 'estimativaMinutos', 'exercicios'],
      },
    },
  },
  required: ['nome', 'semana'],
} as const

const focos = new Set(['corpo_inteiro', 'superiores', 'inferiores', 'condicionamento', 'mobilidade'])

function objeto(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new BadRequestException('O modelo retornou um plano em formato inválido.')
  }
  return valor as Record<string, unknown>
}

function inteiro(valor: unknown, minimo: number, maximo: number) {
  return Number.isInteger(valor) && Number(valor) >= minimo && Number(valor) <= maximo
}

function validarDia(valor: unknown, perfil: PerfilTreino): DiaPlanoModelo {
  const dia = objeto(valor)
  const exercicios = dia.exercicios
  if (!Array.isArray(exercicios) || exercicios.length < 3 || exercicios.length > 4) {
    throw new BadRequestException('Cada treino deve conter de três a quatro exercícios.')
  }
  if (!inteiro(dia.diaSemana, 1, 7)) {
    throw new BadRequestException('O dia de treino retornado é inválido.')
  }
  if (typeof dia.titulo !== 'string' || dia.titulo.trim().length < 3 || dia.titulo.length > 60) {
    throw new BadRequestException('O título de treino retornado é inválido.')
  }
  if (typeof dia.foco !== 'string' || !focos.has(dia.foco)) {
    throw new BadRequestException('O foco de treino retornado é inválido.')
  }
  if (!inteiro(dia.estimativaMinutos, 15, perfil.tempoTreino ?? 0)) {
    throw new BadRequestException('A duração excede o tempo disponível no Perfil.')
  }

  const codigos = new Set<string>()
  const dadosExercicios = exercicios.map((valorExercicio) => {
    const exercicio = objeto(valorExercicio)
    const codigo = exercicio.codigo
    const seguro = typeof codigo === 'string' ? porCodigo.get(codigo) : undefined
    if (!seguro || codigos.has(seguro.codigo)) {
      throw new BadRequestException('O plano contém um exercício desconhecido ou duplicado.')
    }
    if (seguro.equipamentos.some((item) => !perfil.equipamentos.includes(item))) {
      throw new BadRequestException('O plano exige equipamento não cadastrado no Perfil.')
    }
    codigos.add(seguro.codigo)

    const repeticoes = exercicio.repeticoes
    const duracao = exercicio.duracaoSegundos
    const repeticoesValidas = repeticoes === null || inteiro(repeticoes, 6, 15)
    const duracaoValida = duracao === null || inteiro(duracao, 20, 45)
    if (!repeticoesValidas || !duracaoValida || (repeticoes === null) === (duracao === null)) {
      throw new BadRequestException('A dose do exercício deve usar repetições ou duração segura.')
    }
    if (!inteiro(exercicio.series, 1, 3) || !inteiro(exercicio.descansoSegundos, 60, 180)) {
      throw new BadRequestException('O volume ou descanso excede os limites conservadores do TreinaAí.')
    }

    return {
      codigo: seguro.codigo,
      series: Number(exercicio.series),
      repeticoes: repeticoes === null ? null : Number(repeticoes),
      duracaoSegundos: duracao === null ? null : Number(duracao),
      descansoSegundos: Number(exercicio.descansoSegundos),
    }
  })

  return {
    diaSemana: Number(dia.diaSemana),
    titulo: dia.titulo.trim(),
    foco: dia.foco as DiaPlanoModelo['foco'],
    estimativaMinutos: Number(dia.estimativaMinutos),
    exercicios: dadosExercicios,
  }
}

export function validarPlano(valor: unknown, perfil: PerfilTreino): PlanoModelo {
  const plano = objeto(valor)
  if (typeof plano.nome !== 'string' || plano.nome.trim().length < 3 || plano.nome.length > 80) {
    throw new BadRequestException('O nome do plano retornado é inválido.')
  }
  if (!Array.isArray(plano.semana)) {
    throw new BadRequestException('O plano não contém uma organização semanal válida.')
  }

  const limiteDias = Math.min(perfil.diasTreino ?? 0, 5)
  if (plano.semana.length !== limiteDias) {
    throw new BadRequestException('O plano não respeitou a disponibilidade semanal do Perfil.')
  }

  const dias = plano.semana.map((dia) => validarDia(dia, perfil))
  if (new Set(dias.map((dia) => dia.diaSemana)).size !== dias.length) {
    throw new BadRequestException('O plano repetiu um dia da semana.')
  }

  return { nome: plano.nome.trim(), semana: dias.sort((a, b) => a.diaSemana - b.diaSemana) }
}
