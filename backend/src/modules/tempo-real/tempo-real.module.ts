
import { Module, OnModuleDestroy } from '@nestjs/common'
import { OnGatewayInit, WebSocketGateway } from '@nestjs/websockets'
import type { Server, Socket } from 'socket.io'
import { ambiente } from '../../config/ambiente'
import { AuthService, Identidade } from '../auth/auth.service'

function sala(usuario: string) {
  return 'usuario:' + usuario
}

@WebSocketGateway({ path: '/realtime', transports: ['websocket'] })
export class TempoRealGateway implements OnGatewayInit, OnModuleDestroy {
  private servidor?: Server

  constructor(private readonly auth: AuthService) {}

  afterInit(servidor: Server) {
    this.servidor = servidor
    servidor.use(async (socket, next) => {
      try {
        if (!ambiente().origens.includes(socket.handshake.headers.origin ?? '')) {
          throw new Error()
        }

        const token: unknown = socket.handshake.auth.token
        if (typeof token !== 'string' || token.length > 4096) throw new Error()
        socket.data.identidade = await this.auth.validar(token)
        socket.data.token = token
        next()
      } catch {
        next(new Error('Sessão WebSocket inválida.'))
      }
    })
    servidor.on('connection', (socket) => this.iniciarConexao(socket))
  }

  private iniciarConexao(socket: Socket) {
    const identidade: Identidade = socket.data.identidade
    void socket.join(sala(identidade.usuarioId))

    const expiracao = setTimeout(() => socket.disconnect(true), Math.max(0, identidade.expiraEm * 1000 - Date.now()))
    const verificar = setInterval(async () => {
      try {
        await this.auth.validar(socket.data.token)
      } catch {
        socket.disconnect(true)
      }
    }, 15_000)

    socket.once('disconnect', () => {
      clearTimeout(expiracao)
      clearInterval(verificar)
    })
  }

  async notificar(usuarioId: string, evento: string, payload: { eventId: string; recursoId: string; revisao: number }) {
    const sockets = this.servidor?.sockets.adapter.rooms.get(sala(usuarioId))
    for (const id of sockets ?? []) {
      const socket = this.servidor?.sockets.sockets.get(id)
      if (!socket) continue

      try {
        await this.auth.validar(socket.data.token)
      } catch {
        socket.disconnect(true)
        continue
      }

      socket.emit(evento, payload)
    }
  }

  onModuleDestroy() {
    this.servidor?.disconnectSockets(true)
  }
}

@Module({ providers: [TempoRealGateway], exports: [TempoRealGateway] })
export class TempoRealModule {}
