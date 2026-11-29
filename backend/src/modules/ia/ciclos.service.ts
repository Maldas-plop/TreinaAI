import { Injectable, NotFoundException } from '@nestjs/common'
import { Database } from '../../database/database'
import type { MemoriaTreino } from './contratos'

export interface SerieResumo {
  codigo: string
  repeticoesAlvo: number
  repeticoesRealizadas: number | null
  cargaKg: number | null
  rpe: number | null
  rir: number | null
  dificuldade: number | null
  concluida: boolean
  dor: boolean
  recuperacao: number | null
  sessaoEm: string
}

export interface RecomendacaoProgressao {
  codigo: string
  acao: 'progredir' | 'manter' | 'reduzir' | 'avaliacao_profissional'
  mecanismo: 'repeticoes' | 'carga' | 'series' | 'duracao' | 'controle' | 'variacao' | null
  justificativa: string
}

export function recomendarProgressao(series: SerieResumo[]): RecomendacaoProgressao[] {
  const porExercicio = new Map<string, SerieResumo[]>()
  for (const serie of series) {
    const grupo = porExercicio.get(serie.codigo) ?? []
    grupo.push(serie)
    porExercicio.set(serie.codigo, grupo)
  }

  return [...porExercicio.entries()].map(([codigo, registros]) => {
    const sessoes = [...new Set(registros.map((item) => item.sessaoEm))].sort().slice(-2)
    const recentes = registros.filter((item) => sessoes.includes(item.sessaoEm))
    if (recentes.some((item) => item.dor)) {
      return {
        codigo,
        acao: 'avaliacao_profissional',
        mecanismo: null,
        justificativa: 'Foi relatada dor. Suspenda a progressão e procure orientação profissional qualificada.',
      }
    }

    if (recentes.some((item) => item.recuperacao !== null && item.recuperacao <= 2)) {
      return {
        codigo,
        acao: 'reduzir',
        mecanismo: 'controle',
        justificativa: 'A recuperação relatada foi baixa; reduza o estímulo ou priorize uma execução confortável.',
      }
    }

    const esforcoAlto = recentes.some((item) => (
      (item.rpe !== null && item.rpe >= 8.5)
      || (item.rir !== null && item.rir <= 1)
      || (item.dificuldade !== null && item.dificuldade >= 4)
    ))
    if (esforcoAlto) {
      return {
        codigo,
        acao: 'manter',
        mecanismo: 'controle',
        justificativa: 'Esforço ou dificuldade elevados foram relatados; mantenha a dose e revise a técnica.',
      }
    }

    const sessoesConsistentes = sessoes.length >= 2
      && recentes.every((item) => item.concluida)
      && recentes.every((item) => item.repeticoesRealizadas === null
        || item.repeticoesRealizadas >= item.repeticoesAlvo)
      && recentes.every((item) => item.rpe === null || item.rpe <= 7)
      && recentes.every((item) => item.rir === null || item.rir >= 3)

    if (!sessoesConsistentes) {
      return {
        codigo,
        acao: 'manter',
        mecanismo: null,
        justificativa: 'Ainda não há duas sessões consistentes com dados suficientes para sugerir progressão.',
      }
    }

    const ultima = recentes.at(-1)!
    const mecanismo = ultima.repeticoesRealizadas === null
      ? 'duracao'
      : ultima.repeticoesRealizadas < ultima.repeticoesAlvo
        ? 'repeticoes'
        : ultima.cargaKg !== null
          ? 'carga'
          : 'variacao'

    return {
      codigo,
      acao: 'progredir',
      mecanismo,
      justificativa: 'Duas sessões recentes foram concluídas com esforço controlado; considere um ajuste pequeno e reavalie a técnica.',
    }
  })
}

interface LinhaMemoria {
  sessoes: number
  aderencia: number | null
  media_esforco: number | null
  media_recuperacao: number | null
  alertas_dor: number
}

@Injectable()
export class CiclosService {
  constructor(private readonly db: Database) {}

  async memoria(usuarioId: string): Promise<MemoriaTreino> {
    const { rows: [resumo] } = await this.db.query<LinhaMemoria>(`
      WITH concluidas AS (
        SELECT id, total, concluidos
        FROM sessoes_treino
        WHERE usuario_id = $1 AND estado = 'CONCLUIDA'
          AND termino >= now() - interval '12 weeks'
      ), por_sessao AS (
        SELECT s.id, s.concluidos::float / NULLIF(s.total, 0) AS aderencia,
          avg(ds.rpe) AS esforco,
          bool_or(ds.dor) AS dor,
          a.recuperacao, COALESCE(a.dor, false) AS dor_avaliacao
        FROM concluidas s
        LEFT JOIN desempenho_series ds ON ds.sessao_id = s.id AND ds.usuario_id = $1
        LEFT JOIN avaliacao_sessoes a ON a.sessao_id = s.id AND a.usuario_id = $1
        GROUP BY s.id, s.concluidos, s.total, a.recuperacao, a.dor
      )
      SELECT count(*)::integer AS sessoes,
        avg(aderencia)::float8 AS aderencia,
        avg(esforco)::float8 AS media_esforco,
        avg(recuperacao)::float8 AS media_recuperacao,
        count(*) FILTER (WHERE COALESCE(dor, false) OR dor_avaliacao)::integer AS alertas_dor
      FROM por_sessao
    `, [usuarioId])

    const { rows: movimentos } = await this.db.query<{
      codigo: string
      mediasRepeticoes: number | null
      maiorCargaKg: number | null
      esforcoMedio: number | null
      seriesConcluidas: number
    }>(`
      SELECT
        te.caracteristicas->>'codigo' AS codigo,
        avg(ds.repeticoes_realizadas)::float8 AS "mediasRepeticoes",
        max(ds.carga_kg)::float8 AS "maiorCargaKg",
        avg(ds.rpe)::float8 AS "esforcoMedio",
        count(*) FILTER (WHERE ds.concluida)::integer AS "seriesConcluidas"
      FROM desempenho_series ds
      JOIN sessoes_treino s ON s.id = ds.sessao_id AND s.usuario_id = ds.usuario_id
      JOIN treino_exercicios te
        ON te.versao_id = ds.versao_treino_id AND te.posicao = ds.posicao
      WHERE ds.usuario_id = $1 AND s.estado = 'CONCLUIDA'
        AND s.termino >= now() - interval '12 weeks'
        AND te.caracteristicas ? 'codigo'
      GROUP BY te.caracteristicas->>'codigo'
      ORDER BY count(*) DESC
      LIMIT 12
    `, [usuarioId])

    return {
      sessoesRecentes: Number(resumo.sessoes ?? 0),
      aderencia: resumo.aderencia === null ? null : Number(resumo.aderencia),
      cargaRegistrada: movimentos.some((item) => item.maiorCargaKg !== null),
      mediaEsforco: resumo.media_esforco === null ? null : Number(resumo.media_esforco),
      mediaRecuperacao: resumo.media_recuperacao === null ? null : Number(resumo.media_recuperacao),
      alertasDor: Number(resumo.alertas_dor ?? 0),
      movimentos,
    }
  }

  async progresso(usuarioId: string, planoId: string) {
    const { rows: [ciclo] } = await this.db.query<{
      id: string
      nome: string
      duracao_semanas: number | null
      periodizacao: string | null
      inicio_ciclo: Date | null
      dias_planejados: number
      sessoes_realizadas: number
    }>(`
      SELECT p.id, p.nome, p.duracao_semanas, p.periodizacao, p.inicio_ciclo,
        jsonb_array_length(COALESCE(p.dados->'dias', '[]'::jsonb)) AS dias_planejados,
        count(DISTINCT s.id) FILTER (WHERE s.estado = 'CONCLUIDA')::integer AS sessoes_realizadas
      FROM planos_personalizados p
      LEFT JOIN treinos t ON t.plano_ia_id = p.id AND t.usuario_id = p.usuario_id
      LEFT JOIN treino_versoes v ON v.treino_id = t.id
      LEFT JOIN sessoes_treino s ON s.versao_treino_id = v.id AND s.usuario_id = p.usuario_id
        AND s.termino >= COALESCE(p.inicio_ciclo, p.criado_em)
        AND (p.duracao_semanas IS NULL
          OR s.termino < COALESCE(p.inicio_ciclo, p.criado_em) + (p.duracao_semanas::integer * interval '1 week'))
      WHERE p.usuario_id = $1 AND p.id = $2
      GROUP BY p.id
    `, [usuarioId, planoId])
    if (!ciclo) throw new NotFoundException('Ciclo não encontrado para esta conta.')

    const diasPorSemana = Number(ciclo.dias_planejados)
    const semanas = ciclo.duracao_semanas
    const inicio = ciclo.inicio_ciclo
    const semanaAtual = inicio && semanas
      ? Math.min(semanas, Math.max(1, Math.floor((Date.now() - inicio.getTime()) / 604_800_000) + 1))
      : null
    const resumo = inicio && semanas ? await this.progressoBasico(usuarioId, planoId) : null
    const sessoesPlanejadas = semanas === null ? null : diasPorSemana * semanas
    const sessoesEsperadas = semanaAtual === null ? sessoesPlanejadas : diasPorSemana * semanaAtual

    return {
      id: ciclo.id,
      nome: ciclo.nome,
      duracaoSemanas: semanas,
      periodizacao: ciclo.periodizacao,
      semanaAtual,
      semanasConcluidas: semanaAtual === null ? null : Math.max(0, semanaAtual - 1),
      sessoesPlanejadas,
      sessoesRealizadas: Number(ciclo.sessoes_realizadas),
      percentualAdesao: sessoesEsperadas
        ? Math.min(100, Math.round(Number(ciclo.sessoes_realizadas) / sessoesEsperadas * 100))
        : null,
      faseAtual: resumo?.faseAtual ?? null,
    }
  }

  async relatorio(usuarioId: string, planoId: string) {
    const { rows: [ciclo] } = await this.db.query<{
      criado_em: Date
      inicio_ciclo: Date | null
      duracao_semanas: number | null
      dados: Record<string, unknown>
    }>(`
      SELECT criado_em, inicio_ciclo, duracao_semanas, dados
      FROM planos_personalizados
      WHERE id = $1 AND usuario_id = $2
    `, [planoId, usuarioId])
    if (!ciclo) throw new NotFoundException('Ciclo não encontrado para esta conta.')
    const inicio = ciclo.inicio_ciclo
    const semanas = ciclo.duracao_semanas
    const fimPlanejado = inicio && semanas
      ? new Date(inicio.getTime() + semanas * 604_800_000)
      : new Date(Date.now() + 1)
    const fim = new Date(Math.min(fimPlanejado.getTime(), Date.now() + 1))
    const inicioPeriodo = inicio ?? ciclo.criado_em
    const meioPeriodo = new Date(inicioPeriodo.getTime() + (fim.getTime() - inicioPeriodo.getTime()) / 2)

    const { rows: [totais] } = await this.db.query(`
      WITH sessoes AS (
        SELECT s.id, s.total, s.concluidos
        FROM treinos t
        JOIN treino_versoes v ON v.treino_id = t.id
        JOIN sessoes_treino s ON s.versao_treino_id = v.id AND s.usuario_id = $2
        WHERE t.plano_ia_id = $1 AND t.usuario_id = $2
          AND s.estado = 'CONCLUIDA' AND s.termino >= $3 AND s.termino < $4
      ), desempenho AS (
        SELECT ds.sessao_id,
          sum(ds.carga_kg * ds.repeticoes_realizadas) FILTER (WHERE ds.concluida) AS volume,
          sum(ds.duracao_realizada_segundos) FILTER (WHERE ds.concluida) AS duracao,
          avg(ds.rpe) AS esforco,
          avg(ds.dificuldade) AS dificuldade,
          count(*) FILTER (WHERE ds.concluida) AS series_concluidas,
          bool_or(ds.dor) AS dor
        FROM desempenho_series ds
        JOIN sessoes s ON s.id = ds.sessao_id
        WHERE ds.usuario_id = $2
        GROUP BY ds.sessao_id
      ), avaliacoes AS (
        SELECT a.sessao_id, a.avaliacao, a.recuperacao, a.dor
        FROM avaliacao_sessoes a
        JOIN sessoes s ON s.id = a.sessao_id
        WHERE a.usuario_id = $2
      )
      SELECT
        count(*)::integer AS "sessoesRealizadas",
        COALESCE(sum(s.total), 0)::integer AS "exerciciosPrescritos",
        COALESCE(sum(s.concluidos), 0)::integer AS "exerciciosConcluidos",
        COALESCE(sum(d.volume), 0)::float8 AS "volumeCargaRepeticoes",
        sum(d.duracao)::integer AS "duracaoEfetivaSegundos",
        avg(d.esforco)::float8 AS "esforcoMedio",
        avg(d.dificuldade)::float8 AS "dificuldadeMedia",
        COALESCE(sum(d.series_concluidas), 0)::integer AS "seriesConcluidas",
        avg(a.avaliacao)::float8 AS "avaliacaoMedia",
        avg(a.recuperacao)::float8 AS "recuperacaoMedia",
        count(*) FILTER (WHERE COALESCE(d.dor, false) OR COALESCE(a.dor, false))::integer AS "sessoesComDor"
      FROM sessoes s
      LEFT JOIN desempenho d ON d.sessao_id = s.id
      LEFT JOIN avaliacoes a ON a.sessao_id = s.id
    `, [planoId, usuarioId, inicio ?? ciclo.criado_em, fim])

    const { rows: exercicios } = await this.db.query(`
      SELECT te.caracteristicas->>'codigo' AS codigo,
        max(e.nome) AS nome,
        avg(ds.repeticoes_realizadas)::float8 AS repeticoes,
        max(ds.carga_kg)::float8 AS carga_maxima,
        avg(ds.rpe)::float8 AS esforco,
        count(*) FILTER (WHERE ds.concluida)::integer AS "seriesConcluidas",
        avg(ds.repeticoes_realizadas) FILTER (WHERE s.termino < $4)::float8 AS "repeticoesPeriodoInicial",
        avg(ds.repeticoes_realizadas) FILTER (WHERE s.termino >= $4)::float8 AS "repeticoesPeriodoRecente",
        max(ds.carga_kg) FILTER (WHERE s.termino < $4)::float8 AS "cargaPeriodoInicial",
        max(ds.carga_kg) FILTER (WHERE s.termino >= $4)::float8 AS "cargaPeriodoRecente"
      FROM treinos t
      JOIN treino_versoes v ON v.treino_id = t.id
      JOIN treino_exercicios te ON te.versao_id = v.id
      JOIN exercicios e ON e.id = te.exercicio_id
      LEFT JOIN sessoes_treino s ON s.versao_treino_id = v.id AND s.usuario_id = $2
        AND s.estado = 'CONCLUIDA' AND s.termino >= $3 AND s.termino < $5
      LEFT JOIN desempenho_series ds ON ds.sessao_id = s.id AND ds.posicao = te.posicao
        AND ds.usuario_id = $2
      WHERE t.plano_ia_id = $1 AND t.usuario_id = $2
      GROUP BY te.caracteristicas->>'codigo'
      ORDER BY codigo
    `, [planoId, usuarioId, inicioPeriodo, meioPeriodo, fim])

    const progresso = inicio && semanas
      ? await this.progressoBasico(usuarioId, planoId)
      : { semanaAtual: null, faseAtual: null }
    const { rows: series } = await this.db.query<SerieResumo>(`
      SELECT
        te.caracteristicas->>'codigo' AS codigo,
        COALESCE(ds.repeticoes_prescritas, 0)::integer AS "repeticoesAlvo",
        ds.repeticoes_realizadas::integer AS "repeticoesRealizadas",
        ds.carga_kg::float8 AS "cargaKg",
        ds.rpe::float8,
        ds.rir::integer,
        ds.dificuldade::integer,
        ds.concluida,
        (ds.dor OR COALESCE(a.dor, false)) AS dor,
        a.recuperacao::integer,
        s.termino::text AS "sessaoEm"
      FROM treinos t
      JOIN treino_versoes v ON v.treino_id = t.id
      JOIN sessoes_treino s ON s.versao_treino_id = v.id AND s.usuario_id = $2
      JOIN desempenho_series ds ON ds.sessao_id = s.id AND ds.usuario_id = $2
      JOIN treino_exercicios te ON te.versao_id = v.id AND te.posicao = ds.posicao
      LEFT JOIN avaliacao_sessoes a ON a.sessao_id = s.id AND a.usuario_id = $2
      WHERE t.plano_ia_id = $1 AND t.usuario_id = $2 AND s.estado = 'CONCLUIDA'
      ORDER BY s.termino DESC
    `, [planoId, usuarioId])

    const dados = ciclo.dados as { fases?: Array<Record<string, unknown>> }
    return {
      planoId,
      nome: (ciclo.dados as { nome?: string }).nome ?? 'Ciclo de treinamento',
      duracaoSemanas: semanas,
      sessoesRealizadas: Number(totais.sessoesRealizadas ?? 0),
      exerciciosPrescritos: Number(totais.exerciciosPrescritos ?? 0),
      exerciciosConcluidos: Number(totais.exerciciosConcluidos ?? 0),
      volumeCargaRepeticoes: Number(totais.volumeCargaRepeticoes ?? 0),
      duracaoEfetivaSegundos: totais.duracaoEfetivaSegundos === null
        ? null
        : Number(totais.duracaoEfetivaSegundos),
      esforcoMedio: totais.esforcoMedio === null ? null : Number(totais.esforcoMedio),
      dificuldadeMedia: totais.dificuldadeMedia === null ? null : Number(totais.dificuldadeMedia),
      seriesConcluidas: Number(totais.seriesConcluidas ?? 0),
      avaliacaoMedia: totais.avaliacaoMedia === null ? null : Number(totais.avaliacaoMedia),
      recuperacaoMedia: totais.recuperacaoMedia === null ? null : Number(totais.recuperacaoMedia),
      sessoesComDor: Number(totais.sessoesComDor ?? 0),
      comparacaoPorExercicio: exercicios,
      recomendacoes: recomendarProgressao(series),
      semanaAtual: progresso.semanaAtual,
      faseAtual: dados.fases?.find((fase) => (
        progresso.semanaAtual !== null
        && Number(fase.semanaInicial) <= progresso.semanaAtual
        && Number(fase.semanaFinal) >= progresso.semanaAtual
      )) ?? null,
      fontes: (ciclo.dados as { fontes?: unknown[] }).fontes ?? [],
      limitacao: 'A comparação considera somente medidas que foram registradas; campos ausentes não são estimados.',
    }
  }

  private async progressoBasico(usuarioId: string, planoId: string) {
    const progresso = await this.db.query(`
      SELECT p.inicio_ciclo, p.duracao_semanas, p.dados
      FROM planos_personalizados p WHERE p.id = $1 AND p.usuario_id = $2
    `, [planoId, usuarioId])
    const ciclo = progresso.rows[0]
    if (!ciclo?.inicio_ciclo || !ciclo.duracao_semanas) return { semanaAtual: null, faseAtual: null }
    const semanaAtual = Math.min(
      ciclo.duracao_semanas,
      Math.max(1, Math.floor((Date.now() - new Date(ciclo.inicio_ciclo).getTime()) / 604_800_000) + 1),
    )
    const fases = (ciclo.dados as { fases?: Array<Record<string, unknown>> }).fases ?? []
    return {
      semanaAtual,
      faseAtual: fases.find((fase) => Number(fase.semanaInicial) <= semanaAtual
        && Number(fase.semanaFinal) >= semanaAtual) ?? null,
    }
  }
}
