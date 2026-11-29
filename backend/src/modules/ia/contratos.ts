import type { ExercicioSeguro, GrupoMuscular } from './exercicios-seguros'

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
  repeticoesMin: number | null
  repeticoesMax: number | null
  duracaoSegundos: number | null
  descansoSegundos: number
  rpeAlvo: number | null
  rirAlvo: number | null
}

export interface DiaPlanoModelo {
  diaSemana: number
  local: 'casa' | 'academia' | 'ar_livre'
  titulo: string
  foco: string
  gruposMusculares: GrupoMuscular[]
  estimativaMinutos: number
  aquecimento: string
  exercicios: DoseExercicio[]
}

export interface FaseCiclo {
  semanaInicial: number
  semanaFinal: number
  objetivo: string
  estrategia: string
  recuperacao: boolean
}

export interface PlanoModelo {
  nome: string
  duracaoSemanas: 4 | 8 | 12
  periodizacao: 'linear' | 'ondulatoria' | 'autorregulada'
  objetivoCiclo: string
  fases: FaseCiclo[]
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

export interface MemoriaTreino {
  sessoesRecentes: number
  aderencia: number | null
  cargaRegistrada: boolean
  mediaEsforco: number | null
  mediaRecuperacao: number | null
  alertasDor: number
  movimentos: Array<{
    codigo: string
    mediasRepeticoes: number | null
    maiorCargaKg: number | null
    esforcoMedio: number | null
    seriesConcluidas: number
  }>
}

export interface PlanoPersistido {
  id: string
  nome: string
  objetivo: string
  duracaoSemanas: 4 | 8 | 12
  periodizacao: PlanoModelo['periodizacao']
  objetivoCiclo: string
  fases: FaseCiclo[]
  semanaAtual: number | null
  inicioCiclo: string | null
  dias: Array<{ treinoId: number; dia: DiaPlanoPersistido }>
  fontes: FonteCientifica[]
  fundamentacao: 'recuperada' | 'limitada'
  mensagemFundamentacao: string
  criadoEm: string
}
