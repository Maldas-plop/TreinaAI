
import { Controller, Get, Res } from '@nestjs/common'
import type { Response } from 'express'
import { Database } from './database/database'
import { MensageriaService } from './modules/mensageria/mensageria.service'

@Controller('api')
export class AppController {
  constructor(private readonly db: Database, private readonly mensageria: MensageriaService) {}

  @Get('status')
  status() {
    return { projeto: 'TreinaAí', status: 'online', mensagem: 'Backend funcionando corretamente.' }
  }

  @Get('ready')
  async prontidao(@Res({ passthrough: true }) res: Response) {
    let banco = true
    try {
      await this.db.query('SELECT 1 FROM usuarios LIMIT 1')
    } catch {
      banco = false
      res.status(503)
    }
    return {
      status: banco ? 'pronto' : 'indisponivel',
      banco,
      mensageria: this.mensageria.estado,
    }
  }
}
