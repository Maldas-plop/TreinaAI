
import {
  BadRequestException, Body, ConflictException, Controller, Injectable, Module,
  NotFoundException, Param, ParseUUIDPipe, Post, UseGuards,
} from '@nestjs/common'
import type { PoolClient } from 'pg'
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Database } from '../../database/database'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'
import { eventos, registrarEvento } from '../mensageria/outbox'
import { cifrar } from '../perfil/cifra'
import { buscarSessao, representarSessao } from './sessao.repository'
import {
  AtualizarExerciciosInput, AvaliarSessaoInput, IniciarSessaoInput,
  RegistrarDesempenhoInput, SessaoInput,
} from './sessoes.dto'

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

  registrarDesempenho(usuario: string, dados: RegistrarDesempenhoInput) {
    return this.db.transacao(async (cliente) => {
      await this.bloquearUsuario(cliente, usuario)
      const { rows: [sessao] } = await cliente.query<{
        id: string
        estado: string
        versao_treino_id: string
        revisao: number
      }>(`
        SELECT id, estado, versao_treino_id, revisao
        FROM sessoes_treino
        WHERE id = $1 AND usuario_id = $2
        FOR UPDATE
      `, [dados.sessaoId, usuario])
      if (!sessao) throw new NotFoundException('Sessão não encontrada.')
      if (sessao.estado !== 'ATIVA') throw new ConflictException('A sessão já foi encerrada.')

      const { rows: [exercicio] } = await cliente.query<{
        series: number
        repeticoes: string
        caracteristicas: { tipoExecucao?: string } | null
      }>(`
        SELECT series, repeticoes, caracteristicas
        FROM treino_exercicios
        WHERE versao_id = $1 AND posicao = $2
      `, [sessao.versao_treino_id, dados.posicao])
      if (!exercicio) throw new BadRequestException('Exercício fora da versão da sessão.')
      if (dados.series.length === 0 || dados.series.length > exercicio.series) {
        throw new BadRequestException('Informe somente séries prescritas para este exercício.')
      }

      const indices = dados.series.map((serie) => serie.numero)
      if (new Set(indices).size !== indices.length || indices.some((numero) => numero > exercicio.series)) {
        throw new BadRequestException('Os números de série devem ser únicos e respeitar a quantidade prescrita.')
      }
      const execucaoPorDuracao = exercicio.caracteristicas?.tipoExecucao === 'duracao'
      if (dados.series.some((serie) => (
        execucaoPorDuracao
          ? serie.repeticoesRealizadas !== undefined && serie.repeticoesRealizadas !== null
          : serie.duracaoRealizadaSegundos !== undefined && serie.duracaoRealizadaSegundos !== null
      ))) {
        throw new BadRequestException('O registro informado não corresponde ao tipo de execução do exercício.')
      }
      const repeticoesPrescritas = exercicio.caracteristicas?.tipoExecucao === 'repeticoes'
        ? [...exercicio.repeticoes.matchAll(/\d+/g)]
          .map(([valor]) => Number(valor))
          .at(-1) ?? null
        : null

      for (const serie of dados.series) {
        if (serie.rpe !== undefined && serie.rir !== undefined) {
          throw new BadRequestException('Registre RPE ou RIR, não os dois na mesma série.')
        }

        await cliente.query(`
          INSERT INTO desempenho_series (
            usuario_id, sessao_id, versao_treino_id, posicao, numero_serie,
          repeticoes_prescritas, repeticoes_realizadas, carga_kg,
          duracao_realizada_segundos, rpe, rir,
            dificuldade, concluida, dor
          )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          ON CONFLICT (sessao_id, posicao, numero_serie) DO UPDATE SET
            repeticoes_prescritas = EXCLUDED.repeticoes_prescritas,
            repeticoes_realizadas = EXCLUDED.repeticoes_realizadas,
            carga_kg = EXCLUDED.carga_kg,
            duracao_realizada_segundos = EXCLUDED.duracao_realizada_segundos,
            rpe = EXCLUDED.rpe,
            rir = EXCLUDED.rir,
            dificuldade = EXCLUDED.dificuldade,
            concluida = EXCLUDED.concluida,
            dor = EXCLUDED.dor,
            registrado_em = now()
        `, [
          usuario,
          sessao.id,
          sessao.versao_treino_id,
          dados.posicao,
          serie.numero,
          repeticoesPrescritas,
          serie.repeticoesRealizadas ?? null,
          serie.cargaKg ?? null,
          serie.duracaoRealizadaSegundos ?? null,
          serie.rpe ?? null,
          serie.rir ?? null,
          serie.dificuldade ?? null,
          serie.concluida,
          serie.dor,
        ])
      }

      await registrarEvento(cliente, usuario, eventos.sessaoAtualizada, sessao.id, sessao.revisao + 1)
      return { gravadas: dados.series.length }
    })
  }

  avaliar(usuario: string, dados: AvaliarSessaoInput) {
    return this.db.transacao(async (cliente) => {
      await this.bloquearUsuario(cliente, usuario)
      const { rows: [sessao] } = await cliente.query<{ id: string; estado: string }>(`
        SELECT id, estado FROM sessoes_treino WHERE id = $1 AND usuario_id = $2 FOR UPDATE
      `, [dados.sessaoId, usuario])
      if (!sessao) throw new NotFoundException('Sessão não encontrada.')
      if (sessao.estado === 'DESCARTADA') throw new ConflictException('Uma sessão descartada não pode ser avaliada.')

      const desconforto = dados.desconforto?.trim()
      const cifrado = desconforto ? cifrar(desconforto, usuario) : null
      await cliente.query(`
        INSERT INTO avaliacao_sessoes (
          sessao_id, usuario_id, avaliacao, recuperacao, dor, desconforto_cifrado
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (sessao_id) DO UPDATE SET
          avaliacao = EXCLUDED.avaliacao,
          recuperacao = EXCLUDED.recuperacao,
          dor = EXCLUDED.dor,
          desconforto_cifrado = EXCLUDED.desconforto_cifrado,
          criado_em = now()
      `, [sessao.id, usuario, dados.avaliacao ?? null, dados.recuperacao ?? null, dados.dor, cifrado])

      return { salvo: true }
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

@Controller('api/v1/sessoes/me')
@ApiTags('Desempenho de sessões')
@ApiBearerAuth()
@UseGuards(AuthGuard)
class DesempenhoSessaoController {
  constructor(private readonly sessoes: SessoesService) {}

  @Post(':sessaoId/desempenho')
  @ApiOperation({ summary: 'Registrar séries realizadas sem alterar sessões históricas' })
  @ApiBody({ type: RegistrarDesempenhoInput })
  registrar(
    @UsuarioAtual() usuario: string,
    @Param('sessaoId', ParseUUIDPipe) sessaoId: string,
    @Body() dados: RegistrarDesempenhoInput,
  ) {
    return this.sessoes.registrarDesempenho(usuario, { ...dados, sessaoId })
  }

  @Post(':sessaoId/avaliacao')
  @ApiOperation({ summary: 'Registrar percepção da sessão e recuperação; texto livre é cifrado' })
  @ApiBody({ type: AvaliarSessaoInput })
  avaliar(
    @UsuarioAtual() usuario: string,
    @Param('sessaoId', ParseUUIDPipe) sessaoId: string,
    @Body() dados: AvaliarSessaoInput,
  ) {
    return this.sessoes.avaliar(usuario, { ...dados, sessaoId })
  }
}

@Module({
  providers: [SessoesService],
  controllers: [DesempenhoSessaoController],
  exports: [SessoesService],
})
export class SessoesModule {}
