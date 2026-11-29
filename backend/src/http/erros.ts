
import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common'
import type { Response } from 'express'
import { GraphQLError } from 'graphql'

function statusDe(erro: unknown) {
  if (erro instanceof HttpException) return erro.getStatus()
  const status = (erro as { status?: number } | null)?.status
  return status === 400 || status === 413 ? status : 500
}

@Catch()
export class FiltroHttp implements ExceptionFilter {
  catch(erro: unknown, host: ArgumentsHost) {
    const status = statusDe(erro)
    const corpo = erro instanceof HttpException ? erro.getResponse() : null
    const mensagem = typeof corpo === 'string'
      ? corpo
      : (corpo as { message?: string | string[] } | null)?.message
    const mensagemPermitida =
  erro instanceof HttpException
  && (status < 500 || status === 502 || status === 503)

const texto = mensagemPermitida && mensagem
  ? mensagem
  : 'Não foi possível atender à solicitação.'

    if (host.getType<string>() === 'graphql') {
      return new GraphQLError(Array.isArray(texto) ? texto.join(' ') : texto, {
        extensions: { code: status < 500 ? 'REQUEST_REJECTED' : 'INTERNAL_SERVER_ERROR', status },
      })
    }

    const resposta = host.switchToHttp().getResponse<Response>()
    resposta.status(status).json({ status, mensagem: texto })
  }
}
