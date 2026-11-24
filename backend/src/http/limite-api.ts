
import { ExecutionContext, Injectable } from '@nestjs/common'
import { GqlExecutionContext } from '@nestjs/graphql'
import { ThrottlerGuard } from '@nestjs/throttler'
import type { Request, Response } from 'express'

@Injectable()
export class LimiteApi extends ThrottlerGuard {
  protected getRequestResponse(contexto: ExecutionContext) {
    if (contexto.getType<string>() === 'graphql') {
      const { req, res } = GqlExecutionContext.create(contexto).getContext<{ req: Request; res: Response }>()
      return { req, res }
    }
    return super.getRequestResponse(contexto)
  }
}
