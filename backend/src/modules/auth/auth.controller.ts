
import {
  Body, Controller, ForbiddenException, HttpCode, Post, Req, Res,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { IsEmail, IsString, Length, MaxLength } from 'class-validator'
import type { Request, Response } from 'express'
import { ambiente } from '../../config/ambiente'
import { AuthService, validadeRenovacao } from './auth.service'

const cookie = 'treinaai_refresh'
const cookiePath = '/api/v1/auth'

class Credenciais {
  @IsEmail()
  @MaxLength(254)
  email!: string

  @IsString()
  @Length(12, 128)
  senha!: string
}

function proteger(req: Request) {
  if (!ambiente().origens.includes(req.get('origin') ?? '') || req.get('x-treina-csrf') !== '1') {
    throw new ForbiddenException('Origem ou verificação da solicitação inválida.')
  }
}

function opcoesCookie() {
  return { httpOnly: true, secure: ambiente().producao, sameSite: 'strict' as const, path: cookiePath }
}

@Controller(cookiePath)
@Throttle({ default: { ttl: 60_000, limit: 20 } })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('cadastro')
  cadastrar(@Body() dados: Credenciais, @Req() req: Request) {
    proteger(req)
    return this.auth.cadastrar(dados.email, dados.senha)
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() dados: Credenciais, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const { refresh, ...acesso } = await this.auth.login(dados.email, dados.senha)
    res.cookie(cookie, refresh, { ...opcoesCookie(), maxAge: validadeRenovacao * 1000 })
    return acesso
  }

  @Post('renovar')
  @HttpCode(200)
  async renovar(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const { refresh, ...acesso } = await this.auth.renovar(req.cookies[cookie])
    res.cookie(cookie, refresh, { ...opcoesCookie(), maxAge: validadeRenovacao * 1000 })
    return acesso
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const header = req.get('authorization')
    const limpar = await this.auth.logout(req.cookies[cookie], header?.startsWith('Bearer ') ? header.slice(7) : undefined)
    if (limpar) res.clearCookie(cookie, opcoesCookie())
  }
}
