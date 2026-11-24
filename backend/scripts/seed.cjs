
const { existsSync, readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { Client } = require('pg')

if (existsSync('.env')) process.loadEnvFile('.env')

async function seed() {
  if (!process.env.MIGRATION_DATABASE_URL) {
    throw new Error('Configure MIGRATION_DATABASE_URL.')
  }
  if (!/^\/treinaai(?:_[a-z0-9]+)*$/.test(new URL(process.env.MIGRATION_DATABASE_URL).pathname)) {
    throw new Error('Use uma base exclusiva do TreinaAí.')
  }
  const catalogo = JSON.parse(readFileSync(resolve(__dirname, '../seeds/catalogo-v1.json'), 'utf8'))
  const cliente = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL })
  await cliente.connect()

  try {
    await cliente.query('BEGIN')
    for (const [codigo, nome] of Object.entries(catalogo.equipamentos)) {
      await cliente.query('INSERT INTO equipamentos VALUES ($1, $2) ON CONFLICT DO NOTHING', [codigo, nome])
    }

    for (const treino of catalogo.treinos) {
      const versao = treino.id + ':1'
      await cliente.query(`
        INSERT INTO treinos VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING
      `, [treino.id, treino.nome, treino.categoria, treino.descricao, treino.nivel, treino.estimativaMinutos])
      await cliente.query('INSERT INTO treino_versoes VALUES ($1, $2, 1) ON CONFLICT DO NOTHING', [versao, treino.id])

      for (const [posicao, exercicio] of treino.exercicios.entries()) {
        const exercicioId = treino.id * 100 + posicao + 1
        await cliente.query('INSERT INTO exercicios VALUES ($1, $2) ON CONFLICT DO NOTHING', [exercicioId, exercicio.nome])
        await cliente.query(`
          INSERT INTO treino_exercicios VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING
        `, [versao, posicao, exercicioId, exercicio.series, exercicio.repeticoes, exercicio.descanso])
      }
    }
    await cliente.query('COMMIT')
  } catch (erro) {
    await cliente.query('ROLLBACK').catch(() => undefined)
    throw erro
  } finally {
    await cliente.end()
  }
}

seed().catch(() => {
  console.error('Falha ao carregar o catálogo. Confira a conexão e as migrações.')
  process.exitCode = 1
})
