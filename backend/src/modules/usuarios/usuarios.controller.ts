
import { Controller, Get, NotFoundException, UseGuards } from '@nestjs/common'
import { Database } from '../../database/database'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'

@Controller('api/v1/usuarios')
@ApiTags('Usuários')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class UsuariosController {
  constructor(private readonly db: Database) {}

  @Get('me')
  @ApiOperation({ summary: 'Consultar a conta autenticada' })
  @ApiResponse({ status: 200, description: 'Identificador e e-mail da conta autenticada.' })
  @ApiResponse({ status: 401, description: 'Token de acesso inválido.' })
  async me(@UsuarioAtual() usuarioId: string) {
    const { rows: [usuario] } = await this.db.query(
      'SELECT id, email FROM usuarios WHERE id = $1',
      [usuarioId],
    )
    if (!usuario) throw new NotFoundException()
    return usuario
  }
}
