import { Body, Controller, Get, Module, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'
import { PerfilModule } from '../perfil/perfil.module'
import { GERADOR_MODELO, GeminiService } from './gemini.service'
import { GerarPlanoDto, TriagemDto } from './ia.dto'
import { IaService } from './ia.service'
import { LiteraturaService } from './literatura.service'

@Controller('api/v1/ia')
@ApiTags('Treinos personalizados e segurança')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class IaController {
  constructor(private readonly ia: IaService) {}

  @Get('status')
  @ApiOperation({ summary: 'Consultar a configuração do provedor sem expor credenciais' })
  @ApiResponse({ status: 200, description: 'Estado da integração Gemini e Europe PMC.' })
  status() {
    return this.ia.status()
  }

  @Get('triagem')
  @ApiOperation({ summary: 'Consultar o estado da triagem de prontidão' })
  @ApiResponse({ status: 200, description: 'Estado e validade da triagem. As respostas não são devolvidas.' })
  triagem(@UsuarioAtual() usuarioId: string) {
    return this.ia.estadoTriagem(usuarioId)
  }

  @Post('triagem')
  @Throttle({ default: { ttl: 60_000, limit: 8 } })
  @ApiOperation({ summary: 'Registrar respostas à triagem determinística de atividade física' })
  @ApiBody({ type: TriagemDto })
  @ApiResponse({ status: 201, description: 'Triagem armazenada cifrada.' })
  @ApiResponse({ status: 403, description: 'Avaliação profissional recomendada.' })
  responderTriagem(@UsuarioAtual() usuarioId: string, @Body() respostas: TriagemDto) {
    return this.ia.salvarTriagem(usuarioId, respostas)
  }

  @Get('treinos')
  @ApiOperation({ summary: 'Listar planos personalizados da conta autenticada' })
  @ApiResponse({ status: 200, description: 'Planos da conta, com referências recuperadas.' })
  listar(@UsuarioAtual() usuarioId: string) {
    return this.ia.listar(usuarioId)
  }

  @Post('treinos')
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @ApiOperation({ summary: 'Gerar e persistir um plano personalizado com contexto Europe PMC' })
  @ApiBody({ type: GerarPlanoDto })
  @ApiResponse({ status: 201, description: 'Plano validado e persistido no catálogo federado.' })
  @ApiResponse({ status: 403, description: 'Triagem não liberou geração automática.' })
  @ApiResponse({ status: 409, description: 'Triagem desatualizada ou limite horário atingido.' })
  @ApiResponse({ status: 503, description: 'Gemini ou Europe PMC indisponível.' })
  gerar(@UsuarioAtual() usuarioId: string, @Body() pedido: GerarPlanoDto) {
    return this.ia.gerar(usuarioId, pedido)
  }
}

@Module({
  imports: [PerfilModule],
  controllers: [IaController],
  providers: [
    IaService,
    LiteraturaService,
    GeminiService,
    { provide: GERADOR_MODELO, useExisting: GeminiService },
  ],
  exports: [IaService],
})
export class IaModule {}
