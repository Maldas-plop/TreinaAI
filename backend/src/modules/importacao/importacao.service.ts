
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import type { PoolClient } from 'pg'
import { ambiente } from '../../config/ambiente'
import { Database } from '../../database/database'
import { eventos, registrarEvento } from '../mensageria/outbox'
import { PerfilPatch } from '../perfil/perfil.dto'
import { PerfilService } from '../perfil/perfil.service'
import { buscarSessao } from '../sessoes/sessao.repository'
import { ConfirmarImportacao, ImportacaoDados } from './importacao.dto'

type HistoricoLocal = NonNullable<ImportacaoDados['historico']>[number]
type SessaoLocal = NonNullable<ImportacaoDados['ativa']>

function estavel(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(estavel)
  if (valor !== null && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>
    return Object.fromEntries(Object.keys(objeto).sort().map((chave) => [chave, estavel(objeto[chave])]))
  }
  return valor
}

function contemValor(valor: unknown) {
  return valor !== null && valor !== undefined && valor !== ''
}

function comparavel(valor: unknown) {
  return JSON.stringify(Array.isArray(valor) ? [...valor].sort() : valor)
}

function compararPerfil(atual: object, recebido: PerfilPatch = {}) {
  const servidor = atual as Record<string, unknown>
  if (servidor.versao === 0) return []
  return Object.entries(recebido).filter(([campo, valor]) => (
    contemValor(servidor[campo]) && comparavel(servidor[campo]) !== comparavel(valor)
  )).map(([campo]) => campo)
}

function dataValida(data: string) {
  const instante = Date.parse(data)
  return Number.isFinite(instante) && instante <= Date.now()
}

@Injectable()
export class ImportacaoService {
  constructor(private readonly db: Database, private readonly perfil: PerfilService) {}

  async previa(usuario: string, dados: ImportacaoDados) {
    const atual = await this.perfil.ler(usuario)
    return {
      versaoPerfil: atual.versao,
      conflitosPerfil: compararPerfil(atual, dados.perfil),
      totalHistorico: dados.historico?.length ?? 0,
      existeSessaoAtiva: dados.ativa ? !!(await buscarSessao(this.db, usuario)) : false,
    }
  }

  async recibo(usuario: string, id: string) {
    const { rows: [recibo] } = await this.db.query(
      'SELECT id, resultado FROM importacoes_locais WHERE id = $1 AND usuario_id = $2',
      [id, usuario],
    )
    if (!recibo) throw new NotFoundException('Importação não encontrada.')
    return recibo
  }

  confirmar(usuario: string, dados: ConfirmarImportacao) {
    return this.db.transacao(async (cliente) => {
      await cliente.query('SELECT id FROM usuarios WHERE id = $1 FOR UPDATE', [usuario])
      const digest = createHmac('sha256', ambiente().profileKey)
        .update('importacao-v1\0')
        .update(JSON.stringify(estavel(dados)))
        .digest()
      const { rows: [anterior] } = await cliente.query<{ id: string; digest: Buffer; resultado: unknown }>(
        'SELECT id, digest, resultado FROM importacoes_locais WHERE usuario_id = $1 AND chave = $2',
        [usuario, dados.chave],
      )
      if (anterior) {
        if (!anterior.digest.equals(digest)) throw new ConflictException('A chave já foi usada com outros dados.')
        return { id: anterior.id, resultado: anterior.resultado }
      }

      const resultado = {
        perfil: await this.conciliarPerfil(cliente, usuario, dados),
        historico: [] as Array<{ localId: string; estado: string; sessaoId?: string }>,
        ativa: dados.ativa ? await this.importarAtiva(cliente, usuario, dados.ativa) : null,
      }
      for (const sessao of dados.historico ?? []) {
        resultado.historico.push(await this.importarHistorico(cliente, usuario, sessao))
      }

      const { rows: [novo] } = await cliente.query<{ id: string }>(`
        INSERT INTO importacoes_locais (usuario_id, chave, digest, resultado)
        VALUES ($1, $2, $3, $4)
        RETURNING id
      `, [usuario, dados.chave, digest, JSON.stringify(resultado)])
      await registrarEvento(cliente, usuario, eventos.importacaoConcluida, novo.id, 1)
      return { id: novo.id, resultado }
    })
  }

  private async conciliarPerfil(cliente: PoolClient, usuario: string, dados: ConfirmarImportacao) {
    if (!dados.perfil) return null

    const atual = await this.perfil.ler(usuario, cliente)
    const conflitos = compararPerfil(atual, dados.perfil)
    if (dados.substituir?.length && dados.versaoPerfil !== atual.versao) {
      throw new ConflictException('O perfil mudou após a prévia. Revise os conflitos.')
    }

    const alterar = Object.fromEntries(Object.entries(dados.perfil).filter(([campo, valor]) => (
      contemValor(valor)
      && comparavel(Reflect.get(atual, campo)) !== comparavel(valor)
      && (!conflitos.includes(campo) || dados.substituir?.includes(campo))
    )))
    const salvo = await this.perfil.gravar(cliente, usuario, atual.versao, alterar)
    return {
      versao: salvo.versao,
      conflitos: conflitos.filter((campo) => !dados.substituir?.includes(campo)),
      aplicados: Object.keys(alterar),
    }
  }

  private async importarHistorico(cliente: PoolClient, usuario: string, item: HistoricoLocal) {
    const localId = item.id
    if (item.concluidos > item.total || !dataValida(item.termino)
      || (item.inicio && (!dataValida(item.inicio) || Date.parse(item.inicio) > Date.parse(item.termino)))) {
      return { localId, estado: 'invalidado' }
    }

    const { rows: [existente] } = await cliente.query(`
      SELECT s.id, s.estado, s.nome, s.inicio, s.termino, s.duracao_ms, s.concluidos, s.total,
        coalesce(v.treino_id, s.treino_legado_id) AS treino_id
      FROM sessoes_treino s LEFT JOIN treino_versoes v ON v.id = s.versao_treino_id
      WHERE s.usuario_id = $1 AND s.cliente_sessao_id = $2
    `, [usuario, localId])
    if (existente) {
      const iguais = existente.estado === 'CONCLUIDA'
        && existente.nome === item.nome
        && existente.termino?.getTime() === Date.parse(item.termino)
        && (existente.inicio?.getTime() ?? null) === (item.inicio ? Date.parse(item.inicio) : null)
        && (existente.duracao_ms === null ? null : Number(existente.duracao_ms)) === (item.duracaoMs ?? null)
        && existente.concluidos === item.concluidos
        && existente.total === item.total
        && existente.treino_id === (item.treinoId ?? null)
      return { localId, estado: iguais ? 'existente' : 'conflito', sessaoId: existente.id as string }
    }

    const { rows: [criada] } = await cliente.query<{ id: string }>(`
      INSERT INTO sessoes_treino (
        usuario_id, cliente_sessao_id, versao_treino_id, treino_legado_id, nome, estado,
        origem, inicio, termino, duracao_ms, concluidos, total
      )
      VALUES ($1, $2, (SELECT id FROM treino_versoes WHERE treino_id = $3 AND numero = 1), $3,
        $4, 'CONCLUIDA', 'LOCAL', $5, $6, $7, $8, $9)
      RETURNING id
    `, [usuario, localId, item.treinoId ?? null, item.nome, item.inicio ?? null,
      item.termino, item.duracaoMs ?? null, item.concluidos, item.total])

    return { localId, estado: 'importado', sessaoId: criada.id }
  }

  private async importarAtiva(cliente: PoolClient, usuario: string, item: SessaoLocal) {
    const { rows: [existente] } = await cliente.query(`
      SELECT id, estado, inicio, versao_treino_id FROM sessoes_treino
      WHERE usuario_id = $1 AND cliente_sessao_id = $2
    `, [usuario, item.id])
    const versao = item.treinoId + ':1'
    if (existente) {
      const igual = existente.estado === 'ATIVA' && existente.versao_treino_id === versao
        && existente.inicio?.getTime() === Date.parse(item.inicio)
      return { estado: igual ? 'existente' : 'conflito', sessaoId: existente.id }
    }
    if (await buscarSessao(cliente, usuario)) return { estado: 'conflito' }

    const { rows: [treino] } = await cliente.query<{ nome: string; posicoes: number[] }>(`
      SELECT t.nome, ARRAY(SELECT posicao FROM treino_exercicios WHERE versao_id = v.id) AS posicoes
      FROM treino_versoes v JOIN treinos t ON v.treino_id = t.id WHERE v.id = $1
    `, [versao],)
    if (!dataValida(item.inicio) || !treino || item.posicoes.some((posicao) => !treino.posicoes.includes(posicao))) {
      return { estado: 'invalidado' }
    }

    const { rows: [criada] } = await cliente.query<{ id: string }>(`
      INSERT INTO sessoes_treino (
        usuario_id, cliente_sessao_id, versao_treino_id, nome, estado, origem, inicio, concluidos, total
      )
      VALUES ($1, $2, $3, $4, 'ATIVA', 'LOCAL', $5, $6, $7)
      RETURNING id
    `, [usuario, item.id, versao, treino.nome, item.inicio, item.posicoes.length, treino.posicoes.length])
    await cliente.query('INSERT INTO sessao_exercicios SELECT $1, $2, unnest($3::int[])', [criada.id, versao, item.posicoes])

    return { estado: 'importado', sessaoId: criada.id }
  }
}
