
import { Injectable, Module } from '@nestjs/common'
import { Database } from '../../database/database'

@Injectable()
export class CatalogoService {
  constructor(private readonly db: Database) {}

  async listar(usuarioId: string, id?: number, versao?: string) {
    const { rows } = await this.db.query(`
      SELECT t.id, t.nome, t.categoria, t.descricao, t.nivel,
        t.estimativa_minutos AS "estimativaMinutos", v.id AS "versaoId",
        t.usuario_id IS NOT NULL AS personalizado,
        (v.metadados->>'diaSemana')::integer AS "diaSemana",
        v.metadados->>'foco' AS foco,
        COALESCE(v.metadados->'fontes', '[]'::jsonb) AS fontes,
        v.metadados->>'aquecimento' AS aquecimento,
        COALESCE(v.metadados->'seguranca', '[]'::jsonb) AS seguranca,
        v.metadados->>'fundamentacao' AS fundamentacao,
        COALESCE(items.exercicios, '[]'::json) AS exercicios
      FROM treinos t
      JOIN LATERAL (
        SELECT id, metadados FROM treino_versoes
        WHERE treino_id = t.id AND ($3::text IS NULL OR id = $3)
        ORDER BY numero DESC LIMIT 1
      ) v ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'posicao', x.posicao, 'nome', e.nome, 'series', x.series,
          'repeticoes', x.repeticoes, 'descanso', x.descanso,
          'instrucoes', x.instrucoes, 'equipamentos', x.equipamentos
        ) ORDER BY x.posicao) AS exercicios
        FROM treino_exercicios x JOIN exercicios e ON e.id = x.exercicio_id
        WHERE x.versao_id = v.id
      ) items ON true
      WHERE (t.usuario_id IS NULL OR t.usuario_id = $1::uuid)
        AND ($2::integer IS NULL OR t.id = $2)
      ORDER BY t.id
    `, [usuarioId, id ?? null, versao ?? null])
    return rows
  }
}

@Module({ providers: [CatalogoService], exports: [CatalogoService] })
export class CatalogoModule {}
