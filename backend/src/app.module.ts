
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { GraphQLModule } from '@nestjs/graphql'
import { ThrottlerModule } from '@nestjs/throttler'
import type { Request, Response } from 'express'
import { join } from 'node:path'
import { AppController } from './app.controller'
import { ambiente } from './config/ambiente'
import { DatabaseModule } from './database/database'
import { limitarConsulta } from './graphql/limites'
import { TreinoResolver } from './graphql/resolver'
import { LimiteApi } from './http/limite-api'
import { AuthModule } from './modules/auth/auth.module'
import { CatalogoModule } from './modules/catalogo/catalogo.module'
import { ImportacaoModule } from './modules/importacao/importacao.module'
import { IaModule } from './modules/ia/ia.controller'
import { MensageriaModule } from './modules/mensageria/mensageria.module'
import { MetricasModule } from './modules/metricas/metricas.service'
import { PerfilModule } from './modules/perfil/perfil.module'
import { SessoesModule } from './modules/sessoes/sessoes.service'
import { UsuariosModule } from './modules/usuarios/usuarios.module'

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsuariosModule,
    PerfilModule,
    CatalogoModule,
    SessoesModule,
    MetricasModule,
    ImportacaoModule,
    IaModule,
    MensageriaModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 240 }]),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      useFactory: () => ({
        typePaths: [join(__dirname, 'schema.graphql')],
        context: ({ req, res }: { req: Request; res: Response }) => ({ req, res }),
        introspection: !ambiente().producao,
        includeStacktraceInErrorResponses: false,
        validationRules: [limitarConsulta],
      }),
    }),
  ],
  controllers: [AppController],
  providers: [TreinoResolver, { provide: APP_GUARD, useClass: LimiteApi }],
})
export class AppModule {}
