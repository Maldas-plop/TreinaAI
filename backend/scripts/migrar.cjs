
if (require('node:fs').existsSync('.env')) {
  process.loadEnvFile('.env')
}

async function migrar() {
  const { runner } = await import('node-pg-migrate')
  const databaseUrl = process.env.MIGRATION_DATABASE_URL
  if (!databaseUrl) {
    throw new Error('Configure MIGRATION_DATABASE_URL para a base exclusiva do TreinaAí.')
  }
  if (!/^\/treinaai(?:_[a-z0-9]+)*$/.test(new URL(databaseUrl).pathname)) {
    throw new Error('Use uma base exclusiva do TreinaAí.')
  }

  const vector = process.argv.includes('--vector')
  await runner({
    databaseUrl,
    dir: vector ? 'migrations-vector' : 'migrations',
    migrationsTable: vector ? 'migracoes_vector' : 'migracoes_treinaai',
    direction: 'up',
    logger: {
      debug() {},
      info(mensagem) { console.log(mensagem) },
      warn(mensagem) { console.warn(mensagem) },
      error(mensagem) { console.error(mensagem) },
    },
  })
}

migrar().catch(() => {
  console.error('Falha ao aplicar migrações. Confira a conexão, a base e as permissões.')
  process.exitCode = 1
})
