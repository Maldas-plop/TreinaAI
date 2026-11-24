
import { CanActivate, ExecutionContext, Injectable, createParamDecorator } from '@nestjs/common'
import { GqlExecutionContext } from '@nestjs/graphql'
import type { Request } from 'express'
import { AuthService, type Identidade } from './auth.service'

type Pedido = Request & { identidade: Identidade }

function pedido(contexto: ExecutionContext): Pedido {
  if (contexto.getType<string>() === 'graphql') {
    return GqlExecutionContext.create(contexto).getContext<{ req: Pedido }>().req
  }
  return contexto.switchToHttp().getRequest<Pedido>()
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(contexto: ExecutionContext) {
    const req = pedido(contexto)
    const header = req.get('authorization')
    req.identidade = await this.auth.validar(header?.startsWith('Bearer ') ? header.slice(7) : undefined)
    return true
  }
}

export const UsuarioAtual = createParamDecorator(
  (_data: unknown, contexto: ExecutionContext) => pedido(contexto).identidade.usuarioId,
)
