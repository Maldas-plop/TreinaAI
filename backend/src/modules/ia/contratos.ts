import type { ExercicioSeguro } from './exercicios-seguros'

export interface PerfilTreino {
  idade: number | null
  objetivo: string | null
  nivel: string | null
  localTreino: string | null
  diasTreino: number | null
  tempoTreino: number | null
  equipamentos: string[]
  limitacoes: string | null
  versao: number
}

export interface FonteCientifica {
  id: string
  titulo: string
  autores: string | null
  ano: string | null
  doi: string | null
  pmid: string | null
  url: string
  tipo: string
  resumo: string | null
  artigoIntegralDisponivel: boolean
}

export interface DoseExercicio {
  codigo: string
  series: number
  repeticoes: number | null
  duracaoSegundos: number | null
  descansoSegundos: number
}

export interface DiaPlanoModelo {
  diaSemana: number
  titulo: string
  foco: 'corpo_inteiro' | 'superiores' | 'inferiores' | 'condicionamento' | 'mobilidade'
  estimativaMinutos: number
  exercicios: DoseExercicio[]
}

export interface PlanoModelo {
  nome: string
  semana: DiaPlanoModelo[]
}

export interface ExercicioPersistido extends ExercicioSeguro, DoseExercicio {
  posicao: number
  repeticoesTexto: string
}

export interface DiaPlanoPersistido extends DiaPlanoModelo {
  exercicios: ExercicioPersistido[]
  aquecimento: string
  seguranca: string[]
}

export interface PlanoPersistido {
  id: string
  nome: string
  objetivo: string
  dias: Array<{ treinoId: number; dia: DiaPlanoPersistido }>
  fontes: FonteCientifica[]
  fundamentacao: 'recuperada' | 'limitada'
  mensagemFundamentacao: string
  criadoEm: string
}
