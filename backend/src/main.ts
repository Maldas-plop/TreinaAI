
import 'reflect-metadata'
import { ValidationPipe, type INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import cookieParser from 'cookie-parser'
import { json } from 'express'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { ambiente } from './config/ambiente'
import { FiltroHttp } from './http/erros'

export function configurarAplicacao(app: INestApplication) {
  const config = ambiente()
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
  if (!config.producao) {
    const documento = SwaggerModule.createDocument(app, new DocumentBuilder()
      .setTitle('TreinaAí API')
      .setDescription('API REST do MVP TreinaAí. O schema GraphQL está disponível em /graphql.')
      .setVersion('1.0.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', in: 'cookie', name: 'treinaai_refresh' }, 'refreshCookie')
      .build())
    SwaggerModule.setup('docs', app, documento, { jsonDocumentUrl: 'docs/openapi.json' })
  }
  return app
}

export async function criarAplicacao() {
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: false })
  configurarAplicacao(app)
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
