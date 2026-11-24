
import { Injectable, Module } from '@nestjs/common'
import { Database } from '../../database/database'

@Injectable()
export class CatalogoService {
  constructor(private readonly db: Database) {}

  async listar(id?: number, versao?: string) {
    const { rows } = await this.db.query(`
      SELECT t.id, t.nome, t.categoria, t.descricao, t.nivel,
        t.estimativa_minutos AS "estimativaMinutos", v.id AS "versaoId",
        COALESCE(items.exercicios, '[]'::json) AS exercicios
      FROM treinos t
      JOIN LATERAL (
        SELECT id FROM treino_versoes WHERE treino_id = t.id AND ($2::text IS NULL OR id = $2)
        ORDER BY numero DESC LIMIT 1
      ) v ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'posicao', x.posicao, 'nome', e.nome, 'series', x.series,
          'repeticoes', x.repeticoes, 'descanso', x.descanso
        ) ORDER BY x.posicao) AS exercicios
        FROM treino_exercicios x JOIN exercicios e ON e.id = x.exercicio_id
        WHERE x.versao_id = v.id
      ) items ON true
      WHERE ($1::integer IS NULL OR t.id = $1)
      ORDER BY t.id
    `, [id ?? null, versao ?? null])
    return rows
  }
}

@Module({ providers: [CatalogoService], exports: [CatalogoService] })
export class CatalogoModule {}
