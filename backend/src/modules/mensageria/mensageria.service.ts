
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { connect, type ChannelModel, type ConfirmChannel, type ConsumeMessage } from 'amqplib'
import { ambiente } from '../../config/ambiente'
import { Database } from '../../database/database'
import { TempoRealGateway } from '../tempo-real/tempo-real.module'
import { eventos, TipoEvento } from './outbox'

const exchange = 'treinaai.events'
const fila = 'treinaai.realtime'
const mortos = 'treinaai.dead'

const eventosPublicos: Record<TipoEvento, string> = {
  [eventos.sessaoAtualizada]: 'sessao.atualizada',
  [eventos.sessaoConcluida]: 'sessao.concluida',
  [eventos.perfilAtualizado]: 'perfil.atualizado',
  [eventos.importacaoConcluida]: 'importacao.concluida',
}

interface Outbox {
  id: string
  usuario_id: string
  recurso_id: string
  tipo: TipoEvento
  revisao: number
  ocorrido_em: Date
  entregue_em: Date | null
}

@Injectable()
export class MensageriaService implements OnModuleInit, OnModuleDestroy {
  private conexao?: ChannelModel
  private canal?: ConfirmChannel
  private timer?: NodeJS.Timeout
  private executando = false
  private encerrado = false
  estado = ambiente().amqpUrl ? 'conectando' : 'sem_configuracao'

  constructor(private readonly db: Database, private readonly tempoReal: TempoRealGateway) {}

  onModuleInit() {
    if (!ambiente().amqpUrl) return

    this.timer = setInterval(() => void this.ciclo(), 2000)
    void this.ciclo()
  }

  private async conectar() {
    const conexao = await connect(ambiente().amqpUrl!, { timeout: 3500 })
    conexao.on('error', () => { this.estado = 'degradada' })
    conexao.on('close', () => {
      if (this.conexao !== conexao) return
      this.conexao = undefined
      this.canal = undefined
      this.estado = 'degradada'
    })

    try {
      const canal = await conexao.createConfirmChannel()
      canal.on('error', () => { this.estado = 'degradada' })
      canal.on('close', () => {
        if (this.canal === canal) this.canal = undefined
      })
      await canal.assertExchange(exchange, 'topic', { durable: true })
      await canal.assertExchange(mortos, 'fanout', { durable: true })
      await canal.assertQueue(mortos, { durable: true })
      await canal.bindQueue(mortos, mortos, '')
      await canal.assertQueue(fila, { durable: true, deadLetterExchange: mortos })
      await canal.bindQueue(fila, exchange, 'treino.sessao.*.v1')
      await canal.bindQueue(fila, exchange, 'usuario.perfil.atualizado.v1')
      await canal.bindQueue(fila, exchange, 'dados.importacao.concluida.v1')
      await canal.prefetch(5)
      await canal.consume(fila, (mensagem) => {
        if (mensagem) {
          void this.consumir(canal, mensagem).catch(() => conexao.close().catch(() => undefined))
        }
      })
      if (this.encerrado) {
        await conexao.close()
        return
      }
      this.conexao = conexao
      this.canal = canal
      this.estado = 'conectada'
    } catch (erro) {
      await conexao.close().catch(() => undefined)
      throw erro
    }
  }

  private publicar(canal: ConfirmChannel, destino: string, tipo: string, corpo: Buffer, tentativa = 0) {
    return new Promise<void>((resolve, reject) => {
      const prazo = setTimeout(() => reject(new Error('Confirmação do broker indisponível.')), 4000)
      try {
        canal.publish(destino, tipo, corpo, {
          persistent: true,
          contentType: 'application/json',
          headers: { 'x-treina-tentativa': tentativa },
        }, (erro) => {
          clearTimeout(prazo)
          if (erro) reject(erro)
          else resolve()
        })
      } catch (erro) {
        clearTimeout(prazo)
        reject(erro)
      }
    })
  }

  private async ciclo() {
    if (this.executando || this.encerrado) return
    this.executando = true

    try {
      if (!this.canal) {
        await this.conexao?.close().catch(() => undefined)
        await this.conectar()
      }
      const canal = this.canal
      if (!canal) return

      for (let i = 0; i < 20 && !this.encerrado; i += 1) {
        const publicado = await this.db.transacao(async (cliente) => {
          const { rows: [evento] } = await cliente.query<Outbox>(`
            SELECT * FROM outbox_eventos WHERE publicado_em IS NULL
            ORDER BY ocorrido_em, id LIMIT 1 FOR UPDATE SKIP LOCKED
          `)
          if (!evento) return false

          const envelope = {
            eventId: evento.id,
            tipo: evento.tipo,
            versao: 1,
            recursoId: evento.recurso_id,
            ocorridoEm: evento.ocorrido_em.toISOString(),
            revisao: evento.revisao,
          }
          await this.publicar(canal, exchange, evento.tipo, Buffer.from(JSON.stringify(envelope)))
          await cliente.query('UPDATE outbox_eventos SET publicado_em = now() WHERE id = $1', [evento.id])
          return true
        })
        if (!publicado) break
      }
      this.estado = 'conectada'
    } catch {
      this.estado = 'degradada'
      const conexao = this.conexao
      this.conexao = undefined
      this.canal = undefined
      await conexao?.close().catch(() => undefined)
    } finally {
      this.executando = false
    }
  }

  private async consumir(canal: ConfirmChannel, mensagem: ConsumeMessage) {
    let eventoId: string
    try {
      eventoId = JSON.parse(mensagem.content.toString()).eventId
      if (typeof eventoId !== 'string' || !/^[a-f0-9-]{36}$/i.test(eventoId)) throw new Error()
    } catch {
      canal.nack(mensagem, false, false)
      return
    }

    try {
      await this.db.transacao(async (cliente) => {
        const { rows: [evento] } = await cliente.query<Outbox>(
          'SELECT * FROM outbox_eventos WHERE id = $1 FOR UPDATE',
          [eventoId],
        )
        if (!evento || evento.entregue_em || !eventosPublicos[evento.tipo]) return

        await this.tempoReal.notificar(evento.usuario_id, eventosPublicos[evento.tipo], {
          eventId: evento.id,
          recursoId: evento.recurso_id,
          revisao: evento.revisao,
        })
        await cliente.query('UPDATE outbox_eventos SET entregue_em = now() WHERE id = $1', [evento.id])
      })
      canal.ack(mensagem)
    } catch {
      const tentativa = Number(mensagem.properties.headers?.['x-treina-tentativa'] ?? 0)
      try {
        if (tentativa >= 3) {
          canal.nack(mensagem, false, false)
        } else {
          await this.publicar(canal, '', fila, mensagem.content, tentativa + 1)
          canal.ack(mensagem)
        }
      } catch {
        await this.conexao?.close().catch(() => undefined)
      }
    }
  }

  async onModuleDestroy() {
    this.encerrado = true
    clearInterval(this.timer)
    await this.conexao?.close().catch(() => undefined)
  }
}
