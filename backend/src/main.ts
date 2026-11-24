
import 'reflect-metadata'
import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import cookieParser from 'cookie-parser'
import { json } from 'express'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { ambiente } from './config/ambiente'
import { FiltroHttp } from './http/erros'

export async function criarAplicacao() {
  const config = ambiente()
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: false })
  app.use(helmet())
  app.use(json({ limit: '256kb' }))
  app.use(cookieParser())
  app.enableCors({
    origin: config.origens,
    credentials: true,
    exposedHeaders: ['ETag'],
    allowedHeaders: ['Authorization', 'Content-Type', 'If-Match', 'X-Treina-CSRF'],
  })
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false },
  }))
  app.useGlobalFilters(new FiltroHttp())
  return app
}

async function iniciar() {
  const config = ambiente()
  const app = await criarAplicacao()
  app.enableShutdownHooks()
  await app.listen(config.porta, config.host)
  console.log('TreinaAí escutando na porta ' + config.porta)
}

if (require.main === module) {
  iniciar().catch(() => {
    console.error('Falha ao iniciar a API. Confira as variáveis de ambiente e a porta.')
    process.exitCode = 1
  })
}
