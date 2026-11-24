
import { Global, Injectable, Module, OnModuleDestroy } from '@nestjs/common'
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg'
import { ambiente } from '../config/ambiente'

export interface AcessoBanco {
  query<T extends QueryResultRow = QueryResultRow>(sql: string, valores?: unknown[]): Promise<QueryResult<T>>
}

@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool = new Pool({
    connectionString: ambiente().databaseUrl,
    connectionTimeoutMillis: 3000,
    statement_timeout: 8000,
  })

  constructor() {
    this.pool.on('error', () => {
      console.warn('Conexão ociosa com o banco interrompida.')
    })
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, valores: unknown[] = []) {
    return this.pool.query<T>(sql, valores)
  }

  async transacao<T>(executar: (cliente: PoolClient) => Promise<T>): Promise<T> {
    const cliente = await this.pool.connect()
    try {
      await cliente.query('BEGIN')
      const resultado = await executar(cliente)
      await cliente.query('COMMIT')
      return resultado
    } catch (erro) {
      await cliente.query('ROLLBACK').catch(() => undefined)
      throw erro
    } finally {
      cliente.release()
    }
  }

  async onModuleDestroy() {
    await this.pool.end()
  }
}

@Global()
@Module({ providers: [Database], exports: [Database] })
export class DatabaseModule {}
