
import {
  Body, Controller, ForbiddenException, HttpCode, Post, Req, Res,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBody, ApiCookieAuth, ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger'
import { IsEmail, IsString, Length, MaxLength } from 'class-validator'
import type { Request, Response } from 'express'
import { ambiente } from '../../config/ambiente'
import { AuthService, validadeRenovacao } from './auth.service'

const cookie = 'treinaai_refresh'
const cookiePath = '/api/v1/auth'

class Credenciais {
  @ApiProperty({ example: 'usuario@example.org', maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email!: string

  @ApiProperty({ example: 'uma-senha-com-pelo-menos-12-caracteres', minLength: 12, maxLength: 128, format: 'password' })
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
@ApiTags('Autenticação')
@Throttle({ default: { ttl: 60_000, limit: 20 } })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('cadastro')
  @ApiOperation({ summary: 'Criar uma conta' })
  @ApiBody({ type: Credenciais })
  @ApiResponse({ status: 201, description: 'Conta criada.' })
  @ApiResponse({ status: 409, description: 'E-mail já cadastrado.' })
  cadastrar(@Body() dados: Credenciais, @Req() req: Request) {
    proteger(req)
    return this.auth.cadastrar(dados.email, dados.senha)
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Iniciar uma sessão e receber um cookie de renovação HttpOnly' })
  @ApiBody({ type: Credenciais })
  @ApiResponse({ status: 200, description: 'Sessão iniciada.' })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas.' })
  async login(@Body() dados: Credenciais, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const { refresh, ...acesso } = await this.auth.login(dados.email, dados.senha)
    res.cookie(cookie, refresh, { ...opcoesCookie(), maxAge: validadeRenovacao * 1000 })
    return acesso
  }

  @Post('renovar')
  @HttpCode(200)
  @ApiCookieAuth('refreshCookie')
  @ApiOperation({ summary: 'Rotacionar a sessão usando o cookie HttpOnly' })
  @ApiResponse({ status: 200, description: 'Token de acesso renovado.' })
  @ApiResponse({ status: 401, description: 'Cookie de renovação inválido ou revogado.' })
  async renovar(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const { refresh, ...acesso } = await this.auth.renovar(req.cookies[cookie])
    res.cookie(cookie, refresh, { ...opcoesCookie(), maxAge: validadeRenovacao * 1000 })
    return acesso
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth('refreshCookie')
  @ApiOperation({ summary: 'Revogar a sessão atual' })
  @ApiResponse({ status: 204, description: 'Sessão encerrada.' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    proteger(req)
    const header = req.get('authorization')
    const limpar = await this.auth.logout(req.cookies[cookie], header?.startsWith('Bearer ') ? header.slice(7) : undefined)
    if (limpar) res.clearCookie(cookie, opcoesCookie())
  }
}
