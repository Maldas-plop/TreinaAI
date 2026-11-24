
const { randomBytes } = require('node:crypto')
const { spawn, spawnSync } = require('node:child_process')
const { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { basename, dirname, join, resolve } = require('node:path')
const { setTimeout: esperar } = require('node:timers/promises')

const temporario = resolve(tmpdir())
const raiz = mkdtempSync(join(temporario, 'treinaai-pg-test-'))
const dados = join(raiz, 'data')
const arquivoSenha = join(raiz, 'password')
const arquivoLog = join(raiz, 'postgres.log')
const pg = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
const porta = String(Number(process.env.PG_TEST_PORT || '55432'))
const senha = randomBytes(24).toString('base64url')
const senhaApp = randomBytes(24).toString('base64url')
const base = 'treinaai_test'
let postgres

function bin(programa) {
  if (!pg || programa === process.execPath) return programa
  return join(pg, programa + (process.platform === 'win32' ? '.exe' : ''))
}

function executar(programa, args, options = {}) {
  const arquivoSaida = join(raiz, basename(programa) + '.log')
  const descritor = openSync(arquivoSaida, 'a')
  const resultado = spawnSync(bin(programa), args, {
    stdio: ['ignore', descritor, descritor],
    timeout: 60_000,
    windowsHide: true,
    ...options,
  })
  closeSync(descritor)

  if (resultado.status !== 0) {
    const detalhe = readFileSync(arquivoSaida, 'utf8').trim()
    throw new Error('Falha ao executar ' + basename(programa) + ' (' + (resultado.error?.code ?? resultado.status) + '). ' + detalhe)
  }
}

async function iniciarPostgres() {
  const log = openSync(arquivoLog, 'a')
  try {
    postgres = spawn(bin('postgres'), ['-D', dados, '-h', '127.0.0.1', '-p', porta], {
      stdio: ['ignore', log, log],
      windowsHide: true,
    })
    postgres.on('error', () => undefined)
  } finally {
    closeSync(log)
  }

  for (let tentativa = 0; tentativa < 50; tentativa += 1) {
    if (postgres.exitCode !== null || !postgres.pid) break

    const pronto = spawnSync(bin('pg_isready'), ['-h', '127.0.0.1', '-p', porta, '-q', '-t', '1'], {
      stdio: 'ignore',
      windowsHide: true,
      timeout: 2000,
    })
    if (pronto.status === 0) return
    await esperar(200)
  }
  const detalhe = readFileSync(arquivoLog, 'utf8').trim()
  throw new Error('O cluster PostgreSQL isolado não iniciou. ' + detalhe + ' Diagnósticos preservados em ' + raiz)
}

async function testar() {
  let remover = true
  try {
    const brokerTeste = process.env.TREINAAI_TEST_AMQP_URL
    if (brokerTeste) {
      const broker = URL.parse(brokerTeste)
      if (broker?.protocol !== 'amqp:' || broker.pathname !== '/treinaai_test') {
        throw new Error('Use uma conexão AMQP para o vhost de teste treinaai_test.')
      }
    }
    if (!/^\d{4,5}$/.test(porta) || ['3000', '5432', '5173', '5174', '5175'].includes(porta)) {
      throw new Error('Use uma porta exclusiva para os testes.')
    }

    const ocupado = spawnSync(bin('pg_isready'), ['-h', '127.0.0.1', '-p', porta, '-q', '-t', '1'], {
      windowsHide: true,
    })
    if (ocupado.status === 0 || ocupado.status === 1) throw new Error('A porta selecionada já está ocupada.')

    writeFileSync(arquivoSenha, senha + '\n', { mode: 0o600 })
    executar('initdb', ['-D', dados, '-U', 'treinaai_test', '-A', 'scram-sha-256', '--pwfile', arquivoSenha,
      '--locale=C', '--encoding=UTF8'])
    rmSync(arquivoSenha, { force: true })
    await iniciarPostgres()
    executar('createdb', ['-h', '127.0.0.1', '-p', porta, '-U', 'treinaai_test', base], {
      env: { ...process.env, PGPASSWORD: senha },
    })

    executar('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', porta, '-U', 'treinaai_test', base], {
      env: { ...process.env, PGPASSWORD: senha },
      stdio: ['pipe', 'ignore', 'ignore'],
      input: `
        CREATE ROLE treinaai_app_test LOGIN PASSWORD '${senhaApp}';
        GRANT CONNECT ON DATABASE treinaai_test TO treinaai_app_test;
        GRANT USAGE ON SCHEMA public TO treinaai_app_test;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO treinaai_app_test;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO treinaai_app_test;
      `,
    })

    const database = 'postgres://treinaai_test:' + senha + '@127.0.0.1:' + porta + '/' + base
    const ambiente = {
      ...process.env,
      DATABASE_URL: 'postgres://treinaai_app_test:' + senhaApp + '@127.0.0.1:' + porta + '/' + base,
      MIGRATION_DATABASE_URL: database,
      JWT_SECRET: randomBytes(32).toString('base64'),
      PROFILE_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      CORS_ORIGINS: 'http://localhost:5173',
      NODE_ENV: 'test',
      AMQP_URL: brokerTeste || '',
    }
    const opcoes = { env: ambiente, stdio: 'inherit', timeout: 120_000 }
    for (const arquivo of ['scripts/migrar.cjs', 'scripts/migrar.cjs', 'scripts/seed.cjs', 'scripts/seed.cjs']) {
      executar(process.execPath, [arquivo], opcoes)
    }
    executar(process.execPath, [
      '--test',
      'test/api.integration.cjs',
      'test/ia.integration.cjs',
    ], opcoes)
    if (brokerTeste) {
      executar(process.execPath, ['--test', 'test/rabbit.integration.cjs'], opcoes)
    }

    if (process.argv.includes('--browser')) {
      executar(process.execPath, ['test/browser.cjs'], { ...opcoes, timeout: 180_000 })
    }
  } catch (erro) {
    remover = false
    console.error(erro.message)
    console.error('Arquivos de diagnóstico preservados em ' + raiz)
    process.exitCode = 1
  } finally {
    if (postgres?.pid && postgres.exitCode === null) {
      try {
        executar('pg_ctl', ['-D', dados, '-m', 'fast', '-w', 'stop'])
      } catch (erro) {
        remover = false
        console.error('A instância PostgreSQL isolada precisa ser encerrada manualmente. ' + erro.message)
        process.exitCode = 1
      }
    }
    if (remover && dirname(raiz) === temporario && basename(raiz).startsWith('treinaai-pg-test-')) {
      try {
        rmSync(raiz, { recursive: true, force: true, maxRetries: 5 })
      } catch {
        console.error('Os arquivos temporários do teste podem ser removidos quando o processo encerrar.')
      }
    }
  }
}

void testar()
