
import type { AcessoBanco } from '../../database/database'

export type EstadoSessao = 'ATIVA' | 'CONCLUIDA' | 'DESCARTADA'

export interface LinhaSessao {
  id: string
  cliente_sessao_id: string
  treino_id: number | null
  versao_treino_id: string | null
  nome: string
  estado: EstadoSessao
  inicio: Date | null
  termino: Date | null
  duracao_ms: string | null
  concluidos: number
  total: number
  revisao: number
  posicoes: number[]
}

export const camposSessao = `
  s.*, coalesce(v.treino_id, s.treino_legado_id) AS treino_id,
  ARRAY(SELECT posicao FROM sessao_exercicios WHERE sessao_id = s.id ORDER BY posicao) AS posicoes
`

export function representarSessao(item: LinhaSessao) {
  return {
    id: item.id,
    clienteSessaoId: item.cliente_sessao_id,
    treinoId: item.treino_id,
    versaoTreinoId: item.versao_treino_id,
    nome: item.nome,
    estado: item.estado,
    inicio: item.inicio?.toISOString() ?? null,
    termino: item.termino?.toISOString() ?? null,
    duracaoSegundos: item.duracao_ms === null ? null : Number(item.duracao_ms) / 1000,
    exerciciosConcluidos: item.concluidos,
    totalExercicios: item.total,
    posicoesConcluidas: item.posicoes,
    revisao: item.revisao,
  }
}

export async function buscarSessao(acesso: AcessoBanco, usuario: string, id?: string) {
  const { rows: [sessao] } = await acesso.query<LinhaSessao>(`
    SELECT ${camposSessao}
    FROM sessoes_treino s LEFT JOIN treino_versoes v ON v.id = s.versao_treino_id
    WHERE s.usuario_id = $1 AND
      (($2::uuid IS NULL AND s.estado = 'ATIVA') OR s.id = $2)
  `, [usuario, id ?? null])
  return sessao
}
