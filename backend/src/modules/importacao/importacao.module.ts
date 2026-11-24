
import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'
import { PerfilModule } from '../perfil/perfil.module'
import { ConfirmarImportacao, ImportacaoDados } from './importacao.dto'
import { ImportacaoService } from './importacao.service'

@Controller('api/v1/importacoes/locais')
@ApiTags('Importação local')
@ApiBearerAuth()
@UseGuards(AuthGuard)
class ImportacaoController {
  constructor(private readonly service: ImportacaoService) {}

  @Post('previa')
  @ApiOperation({ summary: 'Validar e pré-visualizar dados locais com consentimento' })
  @ApiResponse({ status: 201, description: 'Prévia da importação.' })
  previa(@UsuarioAtual() usuario: string, @Body() dados: ImportacaoDados) {
    return this.service.previa(usuario, dados)
  }

  @Post()
  @ApiOperation({ summary: 'Confirmar uma importação consentida e idempotente' })
  @ApiResponse({ status: 201, description: 'Importação persistida.' })
  @ApiResponse({ status: 409, description: 'Conflito de versão do Perfil.' })
  confirmar(@UsuarioAtual() usuario: string, @Body() dados: ConfirmarImportacao) {
    return this.service.confirmar(usuario, dados)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar o recibo da importação da conta autenticada' })
  @ApiResponse({ status: 200, description: 'Recibo encontrado.' })
  @ApiResponse({ status: 404, description: 'Recibo não encontrado para a conta.' })
  consultar(@UsuarioAtual() usuario: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recibo(usuario, id)
  }
}

@Module({ imports: [PerfilModule], controllers: [ImportacaoController], providers: [ImportacaoService] })
export class ImportacaoModule {}
