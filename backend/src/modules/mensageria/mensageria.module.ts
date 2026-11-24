
import { Module } from '@nestjs/common'
import { TempoRealModule } from '../tempo-real/tempo-real.module'
import { MensageriaService } from './mensageria.service'

@Module({
  imports: [TempoRealModule],
  providers: [MensageriaService],
  exports: [MensageriaService],
})
export class MensageriaModule {}
