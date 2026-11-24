
import type { PoolClient } from 'pg'

export const eventos = {
  sessaoAtualizada: 'treino.sessao.atualizada.v1',
  sessaoConcluida: 'treino.sessao.concluida.v1',
  perfilAtualizado: 'usuario.perfil.atualizado.v1',
  importacaoConcluida: 'dados.importacao.concluida.v1',
} as const

export type TipoEvento = typeof eventos[keyof typeof eventos]

export async function registrarEvento(
  cliente: PoolClient,
  usuarioId: string,
  tipo: TipoEvento,
  recursoId: string,
  revisao: number,
) {
  await cliente.query(`
    INSERT INTO outbox_eventos (usuario_id, tipo, recurso_id, revisao)
    VALUES ($1, $2, $3, $4)
  `, [usuarioId, tipo, recursoId, revisao])
}
