
import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'
import { PerfilModule } from '../perfil/perfil.module'
import { ConfirmarImportacao, ImportacaoDados } from './importacao.dto'
import { ImportacaoService } from './importacao.service'

@Controller('api/v1/importacoes/locais')
@UseGuards(AuthGuard)
class ImportacaoController {
  constructor(private readonly service: ImportacaoService) {}

  @Post('previa')
  previa(@UsuarioAtual() usuario: string, @Body() dados: ImportacaoDados) {
    return this.service.previa(usuario, dados)
  }

  @Post()
  confirmar(@UsuarioAtual() usuario: string, @Body() dados: ConfirmarImportacao) {
    return this.service.confirmar(usuario, dados)
  }

  @Get(':id')
  consultar(@UsuarioAtual() usuario: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recibo(usuario, id)
  }
}

@Module({ imports: [PerfilModule], controllers: [ImportacaoController], providers: [ImportacaoService] })
export class ImportacaoModule {}
