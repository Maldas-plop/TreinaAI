
import { Controller, Get, NotFoundException, UseGuards } from '@nestjs/common'
import { Database } from '../../database/database'
import { AuthGuard, UsuarioAtual } from '../auth/auth.guard'

@Controller('api/v1/usuarios')
@UseGuards(AuthGuard)
export class UsuariosController {
  constructor(private readonly db: Database) {}

  @Get('me')
  async me(@UsuarioAtual() usuarioId: string) {
    const { rows: [usuario] } = await this.db.query(
      'SELECT id, email FROM usuarios WHERE id = $1',
      [usuarioId],
    )
    if (!usuario) throw new NotFoundException()
    return usuario
  }
}
