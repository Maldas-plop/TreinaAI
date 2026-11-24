
import { Body, Controller, Get, Headers, HttpException, Module, Patch, Res, UseGuards } from '@nestjs/common'
import type { Response } from 'express'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'
import { PerfilPatch } from './perfil.dto'
import { PerfilService } from './perfil.service'

function etag(versao: number) {
  return '"' + versao + '"'
}

@Controller('api/v1/perfil/me')
@UseGuards(AuthGuard)
class PerfilController {
  constructor(private readonly perfil: PerfilService) {}

  @Get()
  async ler(@UsuarioAtual() usuarioId: string, @Res({ passthrough: true }) res: Response) {
    const perfil = await this.perfil.ler(usuarioId)
    res.set('ETag', etag(perfil.versao))
    return perfil
  }

  @Patch()
  async atualizar(
    @UsuarioAtual() usuarioId: string,
    @Headers('if-match') versao: string | undefined,
    @Body() dados: PerfilPatch,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!versao || !/^"\d{1,10}"$/.test(versao)) {
      throw new HttpException('Envie a versão do perfil em If-Match.', 428)
    }

    const perfil = await this.perfil.atualizar(usuarioId, Number(versao.slice(1, -1)), dados)
    res.set('ETag', etag(perfil.versao))
    return perfil
  }
}

@Module({ providers: [PerfilService], controllers: [PerfilController], exports: [PerfilService] })
export class PerfilModule {}
