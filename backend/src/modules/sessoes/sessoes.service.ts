
import { BadRequestException, ConflictException, Injectable, Module, NotFoundException } from '@nestjs/common'
import type { PoolClient } from 'pg'
import { Database } from '../../database/database'
import { eventos, registrarEvento } from '../mensageria/outbox'
import { buscarSessao, representarSessao } from './sessao.repository'
import { AtualizarExerciciosInput, IniciarSessaoInput, SessaoInput } from './sessoes.dto'

@Injectable()
export class SessoesService {
  constructor(private readonly db: Database) {}

  async ativa(usuario: string) {
    const sessao = await buscarSessao(this.db, usuario)
    return sessao ? representarSessao(sessao) : null
  }

  private async bloquearUsuario(cliente: PoolClient, usuario: string) {
    await cliente.query('SELECT id FROM usuarios WHERE id = $1 FOR UPDATE', [usuario])
  }

  iniciar(usuario: string, dados: IniciarSessaoInput) {
    return this.db.transacao(async (cliente) => {
      await this.bloquearUsuario(cliente, usuario)

      const { rows: [antiga] } = await cliente.query<{ id: string; treino_id: number | null }>(`
        SELECT s.id, v.treino_id FROM sessoes_treino s
        LEFT JOIN treino_versoes v ON v.id = s.versao_treino_id
        WHERE s.usuario_id = $1 AND s.cliente_sessao_id = $2
      `, [usuario, dados.clienteSessaoId])

      if (antiga) {
        if (antiga.treino_id !== dados.treinoId) throw new ConflictException('Identificador de sessão já utilizado.')
        return representarSessao((await buscarSessao(cliente, usuario, antiga.id))!)
      }

      if (await buscarSessao(cliente, usuario)) throw new ConflictException('Já existe uma sessão em andamento.')

      const { rows: [sessao] } = await cliente.query<{ id: string }>(`
        INSERT INTO sessoes_treino (
          usuario_id, cliente_sessao_id, versao_treino_id, nome, estado, origem, inicio, total
        )
        SELECT $1, $2, v.id, t.nome, 'ATIVA', 'API', clock_timestamp(),
          (SELECT count(*) FROM treino_exercicios WHERE versao_id = v.id)
        FROM treinos t JOIN treino_versoes v ON v.treino_id = t.id
        WHERE t.id = $3 AND (t.usuario_id IS NULL OR t.usuario_id = $1)
        ORDER BY v.numero DESC LIMIT 1
        RETURNING id
      `, [usuario, dados.clienteSessaoId, dados.treinoId])

      if (!sessao) throw new NotFoundException('Treino não encontrado.')
      await registrarEvento(cliente, usuario, eventos.sessaoAtualizada, sessao.id, 1)
      return representarSessao((await buscarSessao(cliente, usuario, sessao.id))!)
    })
  }

  atualizar(usuario: string, dados: AtualizarExerciciosInput) {
    return this.db.transacao(async (cliente) => {
      await this.bloquearUsuario(cliente, usuario)
      const sessao = await buscarSessao(cliente, usuario, dados.sessaoId)
      if (!sessao) throw new NotFoundException('Sessão não encontrada.')
      if (sessao.estado !== 'ATIVA') throw new ConflictException('A sessão já foi encerrada.')

      const posicoes = [...dados.posicoes].sort((a, b) => a - b)
      if (JSON.stringify(posicoes) === JSON.stringify(sessao.posicoes)) return representarSessao(sessao)
      if (sessao.revisao !== dados.revisao) throw new ConflictException('A sessão foi alterada. Atualize os dados.')

      const validas = await cliente.query(`
        SELECT posicao FROM treino_exercicios WHERE versao_id = $1 AND posicao = ANY($2::int[])
      `, [sessao.versao_treino_id, posicoes])
      if (validas.rowCount !== posicoes.length) throw new BadRequestException('Exercício fora da versão do treino.')

      await cliente.query('DELETE FROM sessao_exercicios WHERE sessao_id = $1', [sessao.id])
      await cliente.query(`
        INSERT INTO sessao_exercicios SELECT $1, $2, unnest($3::int[])
      `, [sessao.id, sessao.versao_treino_id, posicoes])
      await cliente.query(`
        UPDATE sessoes_treino SET concluidos = $2, revisao = revisao + 1 WHERE id = $1
      `, [sessao.id, posicoes.length])

      await registrarEvento(cliente, usuario, eventos.sessaoAtualizada, sessao.id, sessao.revisao + 1)
      return representarSessao((await buscarSessao(cliente, usuario, sessao.id))!)
    })
  }

  encerrar(usuario: string, dados: SessaoInput, estado: 'CONCLUIDA' | 'DESCARTADA') {
    return this.db.transacao(async (cliente) => {
      await this.bloquearUsuario(cliente, usuario)
      const sessao = await buscarSessao(cliente, usuario, dados.sessaoId)
      if (!sessao) throw new NotFoundException('Sessão não encontrada.')
      if (sessao.estado === estado) return representarSessao(sessao)
      if (sessao.estado !== 'ATIVA' || sessao.revisao !== dados.revisao) {
        throw new ConflictException('A sessão foi alterada. Atualize os dados.')
      }
      if (estado === 'CONCLUIDA' && (sessao.total === 0 || sessao.concluidos !== sessao.total)) {
        throw new BadRequestException('Conclua todos os exercícios antes de finalizar.')
      }

      await cliente.query(`
        WITH relogio AS (SELECT clock_timestamp() AS fim)
        UPDATE sessoes_treino SET estado = $2, termino = greatest(relogio.fim, inicio),
          duracao_ms = CASE WHEN $2 = 'CONCLUIDA'
            THEN greatest(0, floor(extract(epoch FROM (relogio.fim - inicio)) * 1000))::bigint END,
          revisao = revisao + 1
        FROM relogio WHERE id = $1
      `, [sessao.id, estado])

      const tipo = estado === 'CONCLUIDA' ? eventos.sessaoConcluida : eventos.sessaoAtualizada
      await registrarEvento(cliente, usuario, tipo, sessao.id, sessao.revisao + 1)
      return representarSessao((await buscarSessao(cliente, usuario, sessao.id))!)
    })
  }
}

@Module({ providers: [SessoesService], exports: [SessoesService] })
export class SessoesModule {}
