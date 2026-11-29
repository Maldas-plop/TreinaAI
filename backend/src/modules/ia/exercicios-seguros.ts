export type GrupoMuscular =
  | 'peitoral'
  | 'costas'
  | 'biceps'
  | 'triceps'
  | 'ombros'
  | 'antebracos'
  | 'quadriceps'
  | 'posteriores_coxa'
  | 'gluteos'
  | 'panturrilhas'
  | 'abdomen'
  | 'mobilidade'
  | 'cardiovascular'

export type PadraoMovimento =
  | 'empurrar_horizontal'
  | 'empurrar_vertical'
  | 'puxar_horizontal'
  | 'puxar_vertical'
  | 'agachar'
  | 'dobrar_quadril'
  | 'unilateral'
  | 'flexao_tornozelo'
  | 'estabilidade_tronco'
  | 'flexao_tronco'
  | 'locomocao'
  | 'mobilidade'

export interface ExercicioSeguro {
  codigo: string
  nome: string
  grupoPrincipal: GrupoMuscular
  gruposSecundarios: GrupoMuscular[]
  padrao: PadraoMovimento
  equipamentos: string[]
  locais: Array<'casa' | 'academia' | 'ar_livre'>
  niveis: Array<'iniciante' | 'intermediario' | 'avancado'>
  modalidade: 'forca' | 'estabilidade' | 'mobilidade' | 'cardiovascular'
  tipoExecucao: 'repeticoes' | 'duracao'
  instrucoes: string
  preventivas: string
}

interface DefinicaoExercicio {
  codigo: string
  nome: string
  grupo: GrupoMuscular
  padrao: PadraoMovimento
  equipamentos?: string[]
  niveis?: Array<'iniciante' | 'intermediario' | 'avancado'>
  secundarios?: GrupoMuscular[]
  modalidade?: ExercicioSeguro['modalidade']
  tipoExecucao?: ExercicioSeguro['tipoExecucao']
}

const secundariosPorGrupo: Record<GrupoMuscular, GrupoMuscular[]> = {
  peitoral: ['triceps', 'ombros'],
  costas: ['biceps', 'antebracos'],
  biceps: ['antebracos'],
  triceps: ['peitoral', 'ombros'],
  ombros: ['triceps'],
  antebracos: ['biceps'],
  quadriceps: ['gluteos'],
  posteriores_coxa: ['gluteos'],
  gluteos: ['posteriores_coxa'],
  panturrilhas: [],
  abdomen: [],
  mobilidade: [],
  cardiovascular: ['quadriceps', 'panturrilhas'],
}

const instrucoesPorPadrao: Record<PadraoMovimento, string> = {
  empurrar_horizontal: 'Empurre à frente mantendo punhos alinhados e escápulas apoiadas; retorne com controle.',
  empurrar_vertical: 'Empurre para cima sem arquear a lombar e finalize antes de perder o controle do movimento.',
  puxar_horizontal: 'Puxe em direção ao tronco com coluna neutra e cotovelos conduzindo o movimento.',
  puxar_vertical: 'Puxe em direção à parte alta do tórax sem balançar o tronco ou levar a barra atrás da nuca.',
  agachar: 'Mantenha os pés apoiados, joelhos acompanhando a direção dos pés e amplitude confortável.',
  dobrar_quadril: 'Leve o quadril para trás mantendo a coluna neutra e a carga próxima ao corpo.',
  unilateral: 'Faça os dois lados com apoio estável, amplitude confortável e ritmo controlado.',
  flexao_tornozelo: 'Eleve e abaixe os calcanhares sem quicar; use apoio próximo se precisar de equilíbrio.',
  estabilidade_tronco: 'Mantenha o tronco estável e respire continuamente, sem prender o ar.',
  flexao_tronco: 'Movimente o tronco sem puxar a cabeça e interrompa antes de perder o controle.',
  locomocao: 'Mantenha ritmo confortável, superfície previsível e espaço livre ao redor.',
  mobilidade: 'Explore amplitude confortável lentamente, sem impulso e sem forçar o fim do movimento.',
}

function preventivas(definicao: DefinicaoExercicio) {
  if (definicao.equipamentos?.includes('barra') || definicao.equipamentos?.includes('anilhas')) {
    return 'Use carga leve para aprender o movimento, confira travas e apoios e não tente carga máxima sem supervisão.'
  }
  if (definicao.equipamentos?.some((item) => ['polia', 'aparelhos', 'cardio_maquina'].includes(item))) {
    return 'Ajuste o equipamento antes de iniciar e reduza a carga ou velocidade se a execução perder controle.'
  }
  if (definicao.niveis?.length === 1 && definicao.niveis[0] === 'avancado') {
    return 'Exige experiência técnica; use apenas se já dominar o movimento e houver ambiente e apoio adequados.'
  }
  return 'Use uma variação compatível com sua experiência e interrompa se surgir dor, tontura ou mal-estar.'
}

function locaisCompativeis(equipamentos: string[]) {
  if (equipamentos.some((item) => ['barra', 'anilhas', 'banco', 'polia', 'aparelhos', 'cardio_maquina'].includes(item))) {
    return ['academia'] as const
  }
  if (equipamentos.includes('barra_fixa')) return ['casa', 'academia', 'ar_livre'] as const
  if (equipamentos.length > 0) return ['casa', 'academia'] as const
  return ['casa', 'academia', 'ar_livre'] as const
}

function modalidade(definicao: DefinicaoExercicio): ExercicioSeguro['modalidade'] {
  if (definicao.modalidade) return definicao.modalidade
  if (definicao.grupo === 'mobilidade') return 'mobilidade'
  if (definicao.grupo === 'cardiovascular') return 'cardiovascular'
  if (definicao.grupo === 'abdomen') return 'estabilidade'
  return 'forca'
}

function criarExercicio(definicao: DefinicaoExercicio): ExercicioSeguro {
  const equipamentos = definicao.equipamentos ?? []
  return {
    codigo: definicao.codigo,
    nome: definicao.nome,
    grupoPrincipal: definicao.grupo,
    gruposSecundarios: definicao.secundarios ?? secundariosPorGrupo[definicao.grupo],
    padrao: definicao.padrao,
    equipamentos,
    locais: [...locaisCompativeis(equipamentos)],
    niveis: definicao.niveis ?? ['iniciante', 'intermediario', 'avancado'],
    modalidade: modalidade(definicao),
    tipoExecucao: definicao.tipoExecucao ?? (
      definicao.grupo === 'cardiovascular' || definicao.grupo === 'mobilidade' ? 'duracao' : 'repeticoes'
    ),
    instrucoes: instrucoesPorPadrao[definicao.padrao],
    preventivas: preventivas(definicao),
  }
}

// Lista de movimentos permitidos sob condições de local, equipamento e experiência.
// A presença no catálogo não representa que um exercício seja universalmente seguro.
const definicoes: DefinicaoExercicio[] = [
  { codigo: 'flexao_parede', nome: 'Flexão na parede', grupo: 'peitoral', padrao: 'empurrar_horizontal' },
  { codigo: 'flexao_inclinada', nome: 'Flexão inclinada', grupo: 'peitoral', padrao: 'empurrar_horizontal' },
  { codigo: 'flexao_joelhos', nome: 'Flexão com joelhos apoiados', grupo: 'peitoral', padrao: 'empurrar_horizontal' },
  { codigo: 'flexao_tradicional', nome: 'Flexão tradicional', grupo: 'peitoral', padrao: 'empurrar_horizontal' },
  { codigo: 'supino_solo_halter', nome: 'Supino com halteres no solo', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'supino_reto_barra', nome: 'Supino reto com barra', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['barra', 'anilhas', 'banco'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'supino_inclinado_halter', nome: 'Supino inclinado com halteres', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['halteres', 'banco'] },
  { codigo: 'supino_inclinado_barra', nome: 'Supino inclinado com barra', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['barra', 'anilhas', 'banco'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'crucifixo_halter', nome: 'Crucifixo com halteres', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['halteres', 'banco'] },
  { codigo: 'crucifixo_polia', nome: 'Crucifixo na polia', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['polia'] },
  { codigo: 'crucifixo_maquina', nome: 'Crucifixo na máquina', grupo: 'peitoral', padrao: 'empurrar_horizontal', equipamentos: ['aparelhos'] },
  { codigo: 'flexao_arqueiro', nome: 'Flexão arqueiro', grupo: 'peitoral', padrao: 'empurrar_horizontal', niveis: ['avancado'] },

  { codigo: 'remada_elastico', nome: 'Remada com elástico', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['elasticos'] },
  { codigo: 'remada_halter', nome: 'Remada unilateral com halter', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'remada_curvada_barra', nome: 'Remada curvada com barra', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['barra', 'anilhas'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'remada_sentada', nome: 'Remada sentada na máquina', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['aparelhos'] },
  { codigo: 'remada_baixa_polia', nome: 'Remada baixa na polia', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['polia'] },
  { codigo: 'remada_peito_apoiado', nome: 'Remada com peito apoiado', grupo: 'costas', padrao: 'puxar_horizontal', equipamentos: ['halteres', 'banco'] },
  { codigo: 'puxada_elastico', nome: 'Puxada alta com elástico', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['elasticos'] },
  { codigo: 'puxada_frontal', nome: 'Puxada frontal na polia', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['polia'] },
  { codigo: 'barra_fixa_assistida', nome: 'Barra fixa assistida com elástico', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['barra_fixa', 'elasticos'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'barra_fixa', nome: 'Barra fixa', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['barra_fixa'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'pullover_polia', nome: 'Pullover na polia', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['polia'] },
  { codigo: 'pullover_halter', nome: 'Pullover com halter', grupo: 'costas', padrao: 'puxar_vertical', equipamentos: ['halteres', 'banco'] },

  { codigo: 'rosca_direta_halter', nome: 'Rosca direta com halteres', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'rosca_direta_barra', nome: 'Rosca direta com barra', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['barra'] },
  { codigo: 'rosca_alternada', nome: 'Rosca alternada', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'rosca_martelo', nome: 'Rosca martelo', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'rosca_polia', nome: 'Rosca na polia', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['polia'] },
  { codigo: 'rosca_concentrada', nome: 'Rosca concentrada', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'rosca_barra_fixa_baixa', nome: 'Remada invertida com pegada supinada', grupo: 'biceps', padrao: 'puxar_horizontal', equipamentos: ['barra_fixa'], niveis: ['intermediario', 'avancado'] },

  { codigo: 'triceps_polia', nome: 'Extensão de tríceps na polia', grupo: 'triceps', padrao: 'empurrar_vertical', equipamentos: ['polia'] },
  { codigo: 'triceps_elastico', nome: 'Extensão de tríceps com elástico', grupo: 'triceps', padrao: 'empurrar_vertical', equipamentos: ['elasticos'] },
  { codigo: 'triceps_testa_halter', nome: 'Extensão de tríceps deitado', grupo: 'triceps', padrao: 'empurrar_horizontal', equipamentos: ['halteres', 'banco'] },
  { codigo: 'triceps_coice', nome: 'Extensão de tríceps inclinada', grupo: 'triceps', padrao: 'empurrar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'triceps_maquina', nome: 'Extensão de tríceps na máquina', grupo: 'triceps', padrao: 'empurrar_vertical', equipamentos: ['aparelhos'] },
  { codigo: 'flexao_fechada', nome: 'Flexão com mãos próximas', grupo: 'triceps', padrao: 'empurrar_horizontal', niveis: ['intermediario', 'avancado'] },
  { codigo: 'mergulho_banco', nome: 'Mergulho assistido no banco', grupo: 'triceps', padrao: 'empurrar_horizontal', equipamentos: ['banco'], niveis: ['intermediario', 'avancado'] },

  { codigo: 'desenvolvimento_halter', nome: 'Desenvolvimento sentado com halteres', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['halteres', 'banco'] },
  { codigo: 'desenvolvimento_maquina', nome: 'Desenvolvimento na máquina', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['aparelhos'] },
  { codigo: 'desenvolvimento_barra', nome: 'Desenvolvimento com barra', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['barra', 'anilhas'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'elevacao_lateral_halter', nome: 'Elevação lateral com halteres', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['halteres'] },
  { codigo: 'elevacao_lateral_polia', nome: 'Elevação lateral na polia', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['polia'] },
  { codigo: 'elevacao_frontal', nome: 'Elevação frontal alternada', grupo: 'ombros', padrao: 'empurrar_vertical', equipamentos: ['halteres'] },
  { codigo: 'face_pull', nome: 'Puxada para o rosto', grupo: 'ombros', padrao: 'puxar_horizontal', equipamentos: ['polia'], secundarios: ['costas'] },
  { codigo: 'rotacao_externa', nome: 'Rotação externa com elástico', grupo: 'ombros', padrao: 'puxar_horizontal', equipamentos: ['elasticos'], modalidade: 'estabilidade' },

  { codigo: 'flexao_punho_halter', nome: 'Flexão de punho com halter', grupo: 'antebracos', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'extensao_punho_halter', nome: 'Extensão de punho com halter', grupo: 'antebracos', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'pronosupinacao_halter', nome: 'Pronação e supinação do antebraço', grupo: 'antebracos', padrao: 'puxar_horizontal', equipamentos: ['halteres'] },
  { codigo: 'caminhada_fazendeiro', nome: 'Caminhada do fazendeiro', grupo: 'antebracos', padrao: 'locomocao', equipamentos: ['halteres'], tipoExecucao: 'duracao' },
  { codigo: 'sustentacao_barra', nome: 'Sustentação na barra fixa', grupo: 'antebracos', padrao: 'puxar_vertical', equipamentos: ['barra_fixa'], niveis: ['intermediario', 'avancado'], tipoExecucao: 'duracao' },

  { codigo: 'agachamento_corporal', nome: 'Agachamento com peso corporal', grupo: 'quadriceps', padrao: 'agachar' },
  { codigo: 'sentar_levantar', nome: 'Sentar e levantar da cadeira', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['cadeira'] },
  { codigo: 'agachamento_goblet', nome: 'Agachamento goblet', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['halteres'] },
  { codigo: 'agachamento_halter', nome: 'Agachamento com halter', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['halteres'] },
  { codigo: 'agachamento_barra', nome: 'Agachamento com barra', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['barra', 'anilhas'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'leg_press_leve', nome: 'Leg press', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['aparelhos'] },
  { codigo: 'cadeira_extensora', nome: 'Cadeira extensora', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['aparelhos'] },
  { codigo: 'agachamento_banco', nome: 'Agachamento até o banco', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['cadeira'] },
  { codigo: 'avanco_reverso', nome: 'Avanço reverso', grupo: 'quadriceps', padrao: 'unilateral' },
  { codigo: 'step_up', nome: 'Subida em degrau baixo', grupo: 'quadriceps', padrao: 'unilateral', equipamentos: ['banco'] },
  { codigo: 'agachamento_sumô_halter', nome: 'Agachamento sumô com halter', grupo: 'quadriceps', padrao: 'agachar', equipamentos: ['halteres'] },

  { codigo: 'levantamento_romeno_halter', nome: 'Levantamento romeno com halteres', grupo: 'posteriores_coxa', padrao: 'dobrar_quadril', equipamentos: ['halteres'] },
  { codigo: 'levantamento_romeno_barra', nome: 'Levantamento romeno com barra', grupo: 'posteriores_coxa', padrao: 'dobrar_quadril', equipamentos: ['barra', 'anilhas'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'mesa_flexora', nome: 'Mesa flexora', grupo: 'posteriores_coxa', padrao: 'unilateral', equipamentos: ['aparelhos'] },
  { codigo: 'flexao_joelho_elastico', nome: 'Flexão de joelho com elástico', grupo: 'posteriores_coxa', padrao: 'unilateral', equipamentos: ['elasticos'] },
  { codigo: 'good_morning_elastico', nome: 'Dobradiça de quadril com elástico', grupo: 'posteriores_coxa', padrao: 'dobrar_quadril', equipamentos: ['elasticos'] },
  { codigo: 'ponte_calcanhares', nome: 'Ponte com apoio nos calcanhares', grupo: 'posteriores_coxa', padrao: 'dobrar_quadril' },
  { codigo: 'levantamento_terra_trap', nome: 'Levantamento terra com barra', grupo: 'posteriores_coxa', padrao: 'dobrar_quadril', equipamentos: ['barra', 'anilhas'], niveis: ['avancado'] },
  { codigo: 'flexora_sentada', nome: 'Flexora sentada', grupo: 'posteriores_coxa', padrao: 'unilateral', equipamentos: ['aparelhos'] },

  { codigo: 'ponte_gluteos', nome: 'Ponte de glúteos', grupo: 'gluteos', padrao: 'dobrar_quadril' },
  { codigo: 'hip_thrust_banco', nome: 'Elevação de quadril com apoio', grupo: 'gluteos', padrao: 'dobrar_quadril', equipamentos: ['banco'] },
  { codigo: 'hip_thrust_halter', nome: 'Elevação de quadril com halter', grupo: 'gluteos', padrao: 'dobrar_quadril', equipamentos: ['halteres'] },
  { codigo: 'hip_thrust_barra', nome: 'Elevação de quadril com barra', grupo: 'gluteos', padrao: 'dobrar_quadril', equipamentos: ['barra', 'anilhas', 'banco'], niveis: ['intermediario', 'avancado'] },
  { codigo: 'abducao_elastico', nome: 'Abdução de quadril com elástico', grupo: 'gluteos', padrao: 'unilateral', equipamentos: ['elasticos'] },
  { codigo: 'coice_polia', nome: 'Extensão de quadril na polia', grupo: 'gluteos', padrao: 'unilateral', equipamentos: ['polia'] },
  { codigo: 'avanco_caminhando', nome: 'Avanço caminhando', grupo: 'gluteos', padrao: 'unilateral', niveis: ['intermediario', 'avancado'] },
  { codigo: 'bird_dog_extensao', nome: 'Extensão de quadril em quatro apoios', grupo: 'gluteos', padrao: 'unilateral', modalidade: 'estabilidade' },

  { codigo: 'panturrilha_em_pe', nome: 'Elevação de panturrilha em pé', grupo: 'panturrilhas', padrao: 'flexao_tornozelo' },
  { codigo: 'panturrilha_sentado', nome: 'Elevação de panturrilha sentado', grupo: 'panturrilhas', padrao: 'flexao_tornozelo', equipamentos: ['halteres', 'banco'] },
  { codigo: 'panturrilha_leg_press', nome: 'Elevação de panturrilha no leg press', grupo: 'panturrilhas', padrao: 'flexao_tornozelo', equipamentos: ['aparelhos'] },
  { codigo: 'panturrilha_unilateral', nome: 'Elevação unilateral de panturrilha', grupo: 'panturrilhas', padrao: 'flexao_tornozelo', niveis: ['intermediario', 'avancado'] },

  { codigo: 'dead_bug', nome: 'Dead bug', grupo: 'abdomen', padrao: 'estabilidade_tronco', modalidade: 'estabilidade' },
  { codigo: 'bird_dog', nome: 'Bird dog', grupo: 'abdomen', padrao: 'estabilidade_tronco', modalidade: 'estabilidade' },
  { codigo: 'prancha_joelhos', nome: 'Prancha com joelhos apoiados', grupo: 'abdomen', padrao: 'estabilidade_tronco', modalidade: 'estabilidade', tipoExecucao: 'duracao' },
  { codigo: 'prancha', nome: 'Prancha frontal', grupo: 'abdomen', padrao: 'estabilidade_tronco', modalidade: 'estabilidade', tipoExecucao: 'duracao' },
  { codigo: 'prancha_lateral', nome: 'Prancha lateral modificada', grupo: 'abdomen', padrao: 'estabilidade_tronco', modalidade: 'estabilidade', tipoExecucao: 'duracao' },
  { codigo: 'pallof_press', nome: 'Press anti-rotação', grupo: 'abdomen', padrao: 'estabilidade_tronco', equipamentos: ['elasticos'], modalidade: 'estabilidade' },
  { codigo: 'abdominal_curto', nome: 'Flexão curta do tronco', grupo: 'abdomen', padrao: 'flexao_tronco' },
  { codigo: 'abdominal_maquina', nome: 'Flexão de tronco na máquina', grupo: 'abdomen', padrao: 'flexao_tronco', equipamentos: ['aparelhos'] },
  { codigo: 'rotacao_toracica', nome: 'Rotação torácica em quatro apoios', grupo: 'abdomen', padrao: 'mobilidade', modalidade: 'mobilidade' },
  { codigo: 'passeio_mala', nome: 'Caminhada unilateral com halter', grupo: 'abdomen', padrao: 'locomocao', equipamentos: ['halteres'], modalidade: 'estabilidade', tipoExecucao: 'duracao' },

  { codigo: 'mobilidade_tornozelo', nome: 'Mobilidade de tornozelo na parede', grupo: 'mobilidade', padrao: 'mobilidade' },
  { codigo: 'mobilidade_quadril', nome: 'Mobilidade controlada de quadril', grupo: 'mobilidade', padrao: 'mobilidade' },
  { codigo: 'rotacao_toracica_lateral', nome: 'Rotação torácica deitado de lado', grupo: 'mobilidade', padrao: 'mobilidade' },
  { codigo: 'deslizamento_parede', nome: 'Deslizamento dos braços na parede', grupo: 'mobilidade', padrao: 'mobilidade' },
  { codigo: 'alongamento_dinamico', nome: 'Mobilidade dinâmica de corpo inteiro', grupo: 'mobilidade', padrao: 'mobilidade' },

  { codigo: 'marcha_estacionaria', nome: 'Marcha estacionária', grupo: 'cardiovascular', padrao: 'locomocao', modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
  { codigo: 'caminhada', nome: 'Caminhada em ritmo confortável', grupo: 'cardiovascular', padrao: 'locomocao', modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
  { codigo: 'caminhada_inclinada_esteira', nome: 'Caminhada na esteira', grupo: 'cardiovascular', padrao: 'locomocao', equipamentos: ['cardio_maquina'], modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
  { codigo: 'bicicleta_ergometrica', nome: 'Bicicleta ergométrica', grupo: 'cardiovascular', padrao: 'locomocao', equipamentos: ['cardio_maquina'], modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
  { codigo: 'eliptico', nome: 'Elíptico em ritmo moderado', grupo: 'cardiovascular', padrao: 'locomocao', equipamentos: ['cardio_maquina'], modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
  { codigo: 'step_baixo', nome: 'Subida alternada em degrau baixo', grupo: 'cardiovascular', padrao: 'locomocao', equipamentos: ['banco'], modalidade: 'cardiovascular', tipoExecucao: 'duracao' },
]

export const exerciciosSeguros = definicoes.map(criarExercicio)
export const porCodigo = new Map(exerciciosSeguros.map((item) => [item.codigo, item]))

export function exerciciosCompativeis(local: string, equipamentos: string[], nivel: string) {
  return exerciciosSeguros.filter((exercicio) => (
    exercicio.locais.includes(local as ExercicioSeguro['locais'][number])
    && exercicio.equipamentos.every((item) => equipamentos.includes(item))
    && exercicio.niveis.includes(nivel as ExercicioSeguro['niveis'][number])
  ))
}
