
import { BadRequestException, HttpException, Injectable } from '@nestjs/common'
import type { PoolClient } from 'pg'
import { Database, type AcessoBanco } from '../../database/database'
import { eventos, registrarEvento } from '../mensageria/outbox'
import { fusoValido } from '../metricas/fuso'
import { cifrar, decifrar } from './cifra'
import { PerfilPatch } from './perfil.dto'

type Perfil = Required<PerfilPatch> & { versao: number }

const inicial: Perfil = {
  nome: null,
  idade: null,
  pesoKg: null,
  objetivo: null,
  nivel: null,
  localTreino: null,
  diasTreino: null,
  tempoTreino: null,
  fuso: null,
  equipamentos: [],
  limitacoes: null,
  versao: 0,
}

@Injectable()
export class PerfilService {
  constructor(private readonly db: Database) {}

  async ler(usuarioId: string, acesso: AcessoBanco = this.db): Promise<Perfil> {
    const { rows: [dados] } = await acesso.query<Omit<Perfil, 'pesoKg' | 'limitacoes'> & {
      pesoKg: string | null
      cifrado: Buffer | null
    }>(`
      SELECT p.nome, p.idade, p.peso_kg AS "pesoKg", p.fuso, p.versao,
        t.objetivo, t.nivel, t.local_treino AS "localTreino", t.dias_treino AS "diasTreino",
        t.tempo_treino AS "tempoTreino", l.cifrado,
        ARRAY(SELECT codigo FROM perfil_equipamentos
          WHERE usuario_id = p.usuario_id ORDER BY codigo) AS equipamentos
      FROM perfis p
      LEFT JOIN preferencias_treino t USING (usuario_id)
      LEFT JOIN limitacoes_perfil l USING (usuario_id)
      WHERE p.usuario_id = $1
    `, [usuarioId])
    if (!dados) return { ...inicial }

    const { cifrado, pesoKg, ...perfil } = dados
    return {
      ...perfil,
      pesoKg: pesoKg === null ? null : Number(pesoKg),
      limitacoes: cifrado ? decifrar(cifrado, usuarioId) : null,
    }
  }

  atualizar(usuarioId: string, versao: number, alteracoes: PerfilPatch) {
    return this.db.transacao((cliente) => this.gravar(cliente, usuarioId, versao, alteracoes))
  }

  async gravar(cliente: PoolClient, usuarioId: string, versao: number, alteracoes: PerfilPatch) {
    await cliente.query('SELECT id FROM usuarios WHERE id = $1 FOR UPDATE', [usuarioId])
    const anterior = await this.ler(usuarioId, cliente)
    if (anterior.versao !== versao) throw new HttpException('O perfil foi alterado. Recarregue para comparar.', 412)

    if (Object.keys(alteracoes).length === 0) return anterior
    const novo = { ...anterior, ...alteracoes, versao: anterior.versao + 1 }
    if (novo.nome !== null) {
      novo.nome = novo.nome.trim()
      if (!novo.nome) throw new BadRequestException('Informe um nome válido.')
    }
    if (novo.fuso !== null) novo.fuso = fusoValido(novo.fuso)
    if (novo.limitacoes !== null) novo.limitacoes = novo.limitacoes.trim() || null
    novo.equipamentos = [...novo.equipamentos].sort()

    await cliente.query(`
      INSERT INTO perfis (usuario_id, nome, idade, peso_kg, fuso, versao)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (usuario_id) DO UPDATE
      SET nome = EXCLUDED.nome, idade = EXCLUDED.idade, peso_kg = EXCLUDED.peso_kg,
        fuso = EXCLUDED.fuso, versao = EXCLUDED.versao
    `, [usuarioId, novo.nome, novo.idade, novo.pesoKg, novo.fuso, novo.versao])

    await cliente.query(`
      INSERT INTO preferencias_treino
        (usuario_id, objetivo, nivel, local_treino, dias_treino, tempo_treino)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (usuario_id) DO UPDATE
      SET objetivo = EXCLUDED.objetivo, nivel = EXCLUDED.nivel, local_treino = EXCLUDED.local_treino,
        dias_treino = EXCLUDED.dias_treino, tempo_treino = EXCLUDED.tempo_treino
    `, [usuarioId, novo.objetivo, novo.nivel, novo.localTreino, novo.diasTreino, novo.tempoTreino])

    if (alteracoes.equipamentos !== undefined) {
      await cliente.query('DELETE FROM perfil_equipamentos WHERE usuario_id = $1', [usuarioId])
      await cliente.query(`
        INSERT INTO perfil_equipamentos (usuario_id, codigo)
        SELECT $1, unnest($2::text[])
      `, [usuarioId, novo.equipamentos])
    }

    if (alteracoes.limitacoes !== undefined) {
      if (novo.limitacoes === null) {
        await cliente.query('DELETE FROM limitacoes_perfil WHERE usuario_id = $1', [usuarioId])
      } else {
        await cliente.query(`
          INSERT INTO limitacoes_perfil VALUES ($1, $2)
          ON CONFLICT (usuario_id) DO UPDATE SET cifrado = EXCLUDED.cifrado
        `, [usuarioId, cifrar(novo.limitacoes, usuarioId)])
      }
    }

    await registrarEvento(cliente, usuarioId, eventos.perfilAtualizado, usuarioId, novo.versao)
    return novo
  }
}
