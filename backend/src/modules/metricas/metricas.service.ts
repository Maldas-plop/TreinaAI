
import { BadRequestException, Injectable, Module } from '@nestjs/common'
import { Database } from '../../database/database'
import { camposSessao, LinhaSessao, representarSessao } from '../sessoes/sessao.repository'
import { fusoValido } from './fuso'

export type Periodo = 'ULTIMOS_7_DIAS' | 'ULTIMOS_30_DIAS' | 'COMPLETO'

const totais = `
  count(s.id)::int AS sessoes,
  coalesce(sum(s.concluidos), 0)::int AS exercicios,
  coalesce(sum(s.duracao_ms), 0)::float8 / 1000 AS "duracaoConhecidaSegundos",
  count(s.duracao_ms)::int AS "sessoesComDuracao",
  (count(s.id) - count(s.duracao_ms))::int AS "sessoesSemDuracao"
`

const inicioPeriodo = `
  ($3::integer IS NULL OR s.termino >=
    ((date_trunc('day', now() AT TIME ZONE $2) - ($3::integer - 1) * interval '1 day') AT TIME ZONE $2))
`

function dias(periodo: Periodo) {
  switch (periodo) {
    case 'ULTIMOS_7_DIAS': return 7
    case 'ULTIMOS_30_DIAS': return 30
    case 'COMPLETO': return null
    default: throw new BadRequestException('Período inválido.')
  }
}

function cursor(cru: string | undefined) {
  if (!cru) return [null, null]
  try {
    if (cru.length > 160 || !/^[A-Za-z0-9_-]+$/.test(cru)) throw new Error()
    const [data, id] = Buffer.from(cru, 'base64url').toString('utf8').split('|')
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(data)
      || !Number.isFinite(Date.parse(data))
      || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw new Error()
    return [data, id]
  } catch {
    throw new BadRequestException('Cursor inválido.')
  }
}

@Injectable()
export class MetricasService {
  constructor(private readonly db: Database) {}

  async relatorio(usuario: string, periodo: Periodo, fuso: string) {
    const { rows: [resumo] } = await this.db.query(`
      SELECT ${totais} FROM sessoes_treino s
      WHERE s.usuario_id = $1 AND s.estado = 'CONCLUIDA' AND s.termino <= now() AND ${inicioPeriodo}
    `, [usuario, fusoValido(fuso), dias(periodo)])
    return resumo
  }

  async historico(usuario: string, periodo: Periodo, fuso: string, first: number, after?: string) {
    if (!Number.isInteger(first) || first < 1 || first > 100) {
      throw new BadRequestException('O tamanho da página deve estar entre 1 e 100.')
    }
    const [data, id] = cursor(after)
    const { rows } = await this.db.query<LinhaSessao & { data_cursor: string }>(`
      SELECT ${camposSessao}, to_char(s.termino AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS data_cursor
      FROM sessoes_treino s LEFT JOIN treino_versoes v ON v.id = s.versao_treino_id
      WHERE s.usuario_id = $1 AND s.estado = 'CONCLUIDA' AND s.termino <= now()
        AND ${inicioPeriodo}
        AND ($4::timestamptz IS NULL OR (s.termino, s.id) < ($4::timestamptz, $5::uuid))
      ORDER BY s.termino DESC, s.id DESC LIMIT $6
    `, [usuario, fusoValido(fuso), dias(periodo), data, id, first + 1])

    const pagina = rows.slice(0, first)
    const ultimo = pagina.at(-1)
    return {
      itens: pagina.map(representarSessao),
      temProximaPagina: rows.length > first,
      cursor: ultimo ? Buffer.from(ultimo.data_cursor + '|' + ultimo.id).toString('base64url') : null,
    }
  }

  async progresso(usuario: string, fuso: string) {
    const { rows } = await this.db.query<{
      data: string
      sessoes: number
      exercicios: number
      duracaoConhecidaSegundos: number
      sessoesComDuracao: number
      sessoesSemDuracao: number
      meta: number
    }>(`
      WITH semana AS (SELECT date_trunc('week', now() AT TIME ZONE $2) AS inicio),
      calendario AS (SELECT inicio + indice * interval '1 day' AS dia
        FROM semana CROSS JOIN generate_series(0, 6) AS indice)
      SELECT to_char(c.dia, 'YYYY-MM-DD') AS data, ${totais},
        coalesce((SELECT dias_treino FROM preferencias_treino WHERE usuario_id = $1), 5) AS meta
      FROM calendario c
      LEFT JOIN sessoes_treino s ON s.usuario_id = $1 AND s.estado = 'CONCLUIDA'
        AND s.termino >= c.dia AT TIME ZONE $2
        AND s.termino < (c.dia + interval '1 day') AT TIME ZONE $2 AND s.termino <= now()
      GROUP BY c.dia ORDER BY c.dia
    `, [usuario, fusoValido(fuso)])
    const meta = rows[0].meta
    const resumo = rows.reduce((total, dia) => ({
      sessoes: total.sessoes + dia.sessoes,
      exercicios: total.exercicios + dia.exercicios,
      duracaoConhecidaSegundos: total.duracaoConhecidaSegundos + dia.duracaoConhecidaSegundos,
      sessoesComDuracao: total.sessoesComDuracao + dia.sessoesComDuracao,
      sessoesSemDuracao: total.sessoesSemDuracao + dia.sessoesSemDuracao,
    }), { sessoes: 0, exercicios: 0, duracaoConhecidaSegundos: 0, sessoesComDuracao: 0, sessoesSemDuracao: 0 })

    return {
      inicio: rows[0].data,
      fim: rows.at(-1)!.data,
      dias: rows,
      meta,
      percentual: Math.round(resumo.sessoes / meta * 100),
      resumo,
    }
  }
}

@Module({ providers: [MetricasService], exports: [MetricasService] })
export class MetricasModule {}
