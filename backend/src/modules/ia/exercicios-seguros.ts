export interface ExercicioSeguro {
  codigo: string
  nome: string
  equipamentos: string[]
  instrucoes: string
}

export const exerciciosSeguros: ExercicioSeguro[] = [
  {
    codigo: 'agachamento_corporal',
    nome: 'Agachamento com peso corporal',
    equipamentos: [],
    instrucoes: 'Mantenha os pés apoiados e desça somente até uma amplitude confortável.',
  },
  {
    codigo: 'sentar_levantar',
    nome: 'Sentar e levantar da cadeira',
    equipamentos: [],
    instrucoes: 'Use uma cadeira firme e levante-se sem impulso, mantendo o controle do movimento.',
  },
  {
    codigo: 'flexao_parede',
    nome: 'Flexão na parede',
    equipamentos: [],
    instrucoes: 'Apoie as mãos na parede e mantenha o tronco alinhado durante o movimento.',
  },
  {
    codigo: 'flexao_inclinada',
    nome: 'Flexão inclinada',
    equipamentos: [],
    instrucoes: 'Use um apoio firme, mantenha o corpo alinhado e escolha uma altura confortável.',
  },
  {
    codigo: 'ponte_gluteos',
    nome: 'Ponte de glúteos',
    equipamentos: [],
    instrucoes: 'Deite-se de costas, apoie os pés e eleve o quadril sem forçar a lombar.',
  },
  {
    codigo: 'bird_dog',
    nome: 'Bird dog',
    equipamentos: [],
    instrucoes: 'Em quatro apoios, estenda braço e perna opostos sem girar o tronco.',
  },
  {
    codigo: 'dead_bug',
    nome: 'Dead bug',
    equipamentos: [],
    instrucoes: 'Deitado de costas, mova braço e perna opostos em ritmo lento e controlado.',
  },
  {
    codigo: 'panturrilha_em_pe',
    nome: 'Elevação de panturrilha em pé',
    equipamentos: [],
    instrucoes: 'Eleve os calcanhares com apoio próximo para equilíbrio e retorne lentamente.',
  },
  {
    codigo: 'marcha_estacionaria',
    nome: 'Marcha estacionária',
    equipamentos: [],
    instrucoes: 'Marche sem impacto em ritmo confortável e interrompa se sentir mal-estar.',
  },
  {
    codigo: 'remada_elastico',
    nome: 'Remada com elástico',
    equipamentos: ['elasticos'],
    instrucoes: 'Prenda o elástico com segurança e puxe os cotovelos para trás sem encolher os ombros.',
  },
  {
    codigo: 'agachamento_halter',
    nome: 'Agachamento com halter',
    equipamentos: ['halteres'],
    instrucoes: 'Segure o halter perto do peito e use uma amplitude confortável.',
  },
  {
    codigo: 'remada_halter',
    nome: 'Remada com halter',
    equipamentos: ['halteres'],
    instrucoes: 'Apoie uma mão em superfície firme e mantenha o tronco estável ao remar.',
  },
  {
    codigo: 'supino_solo_halter',
    nome: 'Supino com halteres no solo',
    equipamentos: ['halteres'],
    instrucoes: 'Deite-se no solo e mova os halteres sem bater os cotovelos no chão.',
  },
  {
    codigo: 'puxada_elastico',
    nome: 'Puxada com elástico',
    equipamentos: ['elasticos'],
    instrucoes: 'Confira a fixação do elástico e puxe em direção ao peito com controle.',
  },
  {
    codigo: 'leg_press_leve',
    nome: 'Leg press leve',
    equipamentos: ['aparelhos'],
    instrucoes: 'Ajuste a máquina com profissional e não trave os joelhos ao estender as pernas.',
  },
  {
    codigo: 'remada_sentada',
    nome: 'Remada sentada na máquina',
    equipamentos: ['aparelhos'],
    instrucoes: 'Ajuste a máquina e mantenha o tronco estável durante a puxada.',
  },
]

export const porCodigo = new Map(exerciciosSeguros.map((item) => [item.codigo, item]))
