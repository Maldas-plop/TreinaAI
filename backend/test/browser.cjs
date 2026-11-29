
const assert = require('node:assert/strict')
const { spawn, spawnSync } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { mkdtemp, readFile, rm } = require('node:fs/promises')
const net = require('node:net')
const { tmpdir } = require('node:os')
const { basename, dirname, join, resolve } = require('node:path')
const { criarAplicacao } = require('../dist/main')
const { aguardar, conectar, criarContexto } = require('./chrome.cjs')

let origem = 'http://localhost:5173'
let apiUrl = 'http://localhost:3000'
const senha = 'Senha exclusiva do teste 2026!'
const roteiro = {
  inicio: '.home-page',
  treinos: '.treino-catalogo',
  progresso: '.progresso-page',
  relatorios: '.relatorios-page',
  perfil: '.perfil-form',
}

async function alocarPorta() {
  const servidor = net.createServer()
  await new Promise((resolve, reject) => {
    servidor.once('error', reject)
    servidor.listen(0, '127.0.0.1', resolve)
  })
  const { port } = servidor.address()
  await new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve()))
  return port
}

async function iniciarFrontends(processos, portas) {
  const projetos = [
    ['frontend-react', portas.react],
    ['frontend-vue', portas.vue],
    ['shell', portas.shell],
  ]
  for (const [projeto, porta] of projetos) {
    const url = 'http://localhost:' + porta
    const pontoDeEntrada = projeto === 'shell' ? '/' : '/remoteEntry.js'
    const existente = await fetch(url, { signal: AbortSignal.timeout(700) }).catch(() => null)
    if (!existente?.ok) {
      const pasta = resolve('..', projeto)
      const windows = process.platform === 'win32'
      const comando = windows ? 'cmd.exe' : 'npm'
      const argumentos = windows ? ['/d', '/c', 'npm.cmd run dev -- --force'] : ['run', 'dev', '--', '--force']
      const vite = spawn(comando, argumentos, {
        cwd: pasta,
        // O plugin de federação é desativado quando o Vite herda NODE_ENV=test.
        env: {
          ...process.env,
          NODE_ENV: 'development',
          TREINAAI_VITE_PORT: String(porta),
          TREINAAI_VITE_ORIGIN: url,
          VITE_API_URL: apiUrl,
          TREINAAI_REACT_REMOTE_URL: 'http://localhost:' + portas.react + '/remoteEntry.js',
          TREINAAI_VUE_REMOTE_URL: 'http://localhost:' + portas.vue + '/remoteEntry.js',
        },
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
      })
      vite.stderr.once('data', (dados) => process.stderr.write(dados.subarray(0, 2000)))
      vite.on('error', () => undefined)
      processos.push(vite)
    }

    await aguardar(async () => (await fetch(url + pontoDeEntrada, { signal: AbortSignal.timeout(3000) })).ok, projeto)
  }
}

function confirmarAcao(contexto, seletor, texto) {
  return aguardar(async () => (await contexto.texto(seletor))?.includes(texto), texto)
}

async function autenticar(contexto, email, cadastro) {
  await contexto.abrir(origem + (cadastro ? '/#/cadastro' : '/#/login'))
  await contexto.elemento('.auth-page form')
  await contexto.preencher('.auth-page input[type=email]', email)
  await contexto.preencher('.auth-page input[type=password]', senha)
  if (cadastro) await contexto.preencher('.auth-page input[name=confirmacao]', senha)
  await contexto.clicar('.auth-page button[type=submit]')
  await aguardar(() => contexto.avaliar('document.querySelector(".shell-account-email")?.textContent === ' + JSON.stringify(email)), 'autenticação')
  await contexto.elemento(roteiro.inicio)
}

async function salvarPerfil(contexto) {
  await contexto.destino('perfil', roteiro.perfil)
  assert.equal(await contexto.avaliar('document.querySelectorAll(".perfil-form").length'), 1)
  const campos = {
    nome: 'Conta de teste',
    idade: '35',
    peso: '72.5',
    objetivo: 'saude',
    nivel: 'iniciante',
    localTreino: 'casa',
    diasTreino: '3',
    tempoTreino: '30',
  }

  for (const [campo, valor] of Object.entries(campos)) {
    const tipo = ['nome', 'idade', 'peso'].includes(campo) ? 'input' : 'select'
    await contexto.preencher('#perfil-' + campo, valor, tipo)
  }
  await contexto.clicar('.perfil-form button[type=submit]')
  try {
    await confirmarAcao(contexto, '.perfil-form [role=status]', 'Perfil salvo na sua conta')
  } catch (erro) {
    const resposta = await contexto.texto('.perfil-form [role=alert]')
    throw new Error(erro.message + (resposta ? ' · ' + resposta : ''))
  }
}

async function iniciarSessao(contexto) {
  await contexto.destino('treinos', roteiro.treinos)
  await contexto.clicar('.treino-card button')
  await contexto.elemento('.treino-sessao')
  await contexto.clicar('.exercicio-concluir')
  await confirmarAcao(contexto, '.progresso-sessao', '1 de 3')
}

async function validarResponsividade(contexto) {
  for (const largura of [390, 900, 1440]) {
    await contexto.enviar('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    })
    for (const [id, seletor] of Object.entries(roteiro)) {
      await contexto.destino(id, seletor)
      assert.equal(await contexto.avaliar('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, id)
      assert.equal(await contexto.avaliar('document.querySelector(".shell-nav [aria-current=page]").hash'), '#/' + id)
    }
  }
}

async function testar() {
  const portas = {
    api: await alocarPorta(),
    react: await alocarPorta(),
    vue: await alocarPorta(),
    shell: await alocarPorta(),
  }
  apiUrl = 'http://localhost:' + portas.api
  origem = 'http://localhost:' + portas.shell
  process.env.CORS_ORIGINS = origem
  const app = await criarAplicacao()
  const processos = []
  const temporario = resolve(tmpdir())
  const perfil = await mkdtemp(join(temporario, 'treinaai-chrome-test-'))
  let browser

  try {
    await app.listen(portas.api, 'localhost')
    await iniciarFrontends(processos, portas)

    const binario = process.env.CHROME_PATH || (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : 'chromium')
    const chrome = spawn(binario, [
      '--headless=new',
      '--no-first-run',
      '--disable-gpu',
      '--remote-debugging-port=0',
      '--user-data-dir=' + perfil,
      'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    chrome.on('error', () => undefined)
    processos.push(chrome)

    const [porta, caminho] = (await aguardar(() => readFile(join(perfil, 'DevToolsActivePort'), 'utf8'), 'iniciar Chrome')).trim().split(/\r?\n/)
    browser = await conectar('ws://127.0.0.1:' + porta + caminho)
    const primeiro = await criarContexto(browser, porta)
    const segundo = await criarContexto(browser, porta)
    const erros = []
    let etapa = 'modo local'

    try {
      for (const contexto of [primeiro, segundo]) {
        contexto.on('Runtime.exceptionThrown', ({ exceptionDetails }) => erros.push(exceptionDetails.text))
        contexto.on('Runtime.consoleAPICalled', ({ type, args }) => {
          if (type === 'error') erros.push(args.map((arg) => arg.value ?? arg.description).join(' '))
        })
      }

      const email = randomUUID() + '@example.test'
      await primeiro.abrir(origem)
      await primeiro.elemento(roteiro.inicio)
      await confirmarAcao(primeiro, '.shell-local-status', 'Modo local')
      await primeiro.avaliar(`
        localStorage.setItem('historicoTreinaAi', JSON.stringify([{
          id: 1710000001, nome: 'Sessão legada', data: new Date().toISOString(),
          exerciciosConcluidos: 3, totalExercicios: 3
        }]))
      `)
      for (const [id, seletor] of Object.entries(roteiro)) {
        await primeiro.destino(id, seletor)
        await primeiro.elemento(seletor)
      }

      etapa = 'cadastro e importação'
      await autenticar(primeiro, email, true)
      await primeiro.elemento('.importacao-local')
      await primeiro.clicar('.importacao-local button')
      await primeiro.clicar('.importacao-local input[type=checkbox]')
      await primeiro.clicar('.importacao-local .treina-button')
      await aguardar(() => primeiro.avaliar('Array.from(document.querySelectorAll(".importacao-local button")).some(b => b.textContent.includes("Confirmar importação"))'), 'prévia autorizada')
      await primeiro.clicar('.importacao-local .treina-button')
      await confirmarAcao(primeiro, '.importacao-local [role=status]', '1 importados')
      assert.equal(await primeiro.avaliar('JSON.parse(localStorage.getItem("historicoTreinaAi")).length'), 1)

      etapa = 'Perfil e início do treino'
      await salvarPerfil(primeiro)
      await iniciarSessao(primeiro)

      etapa = 'segunda janela e conclusão'
      await autenticar(segundo, email, false)
      await segundo.destino('perfil', roteiro.perfil)
      assert.equal(await segundo.avaliar('document.querySelector("#perfil-nome").value'), 'Conta de teste')
      await segundo.destino('treinos', '.treino-sessao')
      await confirmarAcao(segundo, '.progresso-sessao', '1 de 3')
      await segundo.enviar('Page.reload')
      await confirmarAcao(segundo, '.progresso-sessao', '1 de 3')

      await segundo.clicar('.exercicio-card:nth-of-type(2) .exercicio-concluir')
      await confirmarAcao(segundo, '.progresso-sessao', '2 de 3')
      await segundo.clicar('.exercicio-card:nth-of-type(3) .exercicio-concluir')
      await confirmarAcao(segundo, '.progresso-sessao', '3 de 3')
      await segundo.clicar('[data-testid="treino-finalizar"]')
      await segundo.elemento('.treino-concluido')

      etapa = 'relatórios e responsividade'
      await primeiro.destino('relatorios', roteiro.relatorios)
      await confirmarAcao(primeiro, '.relatorios-page', 'Treino de Peito')
      await confirmarAcao(primeiro, '.relatorios-page', 'Duração não registrada')
      await primeiro.destino('progresso', roteiro.progresso)
      await confirmarAcao(primeiro, '.progresso-page', '3 treinos')
      await validarResponsividade(primeiro)

      etapa = 'API indisponível durante sessão autenticada'
      await primeiro.enviar('Network.setBlockedURLs', { urls: [apiUrl + '/graphql'] })
      await primeiro.abrir(origem + '/#/progresso')
      await primeiro.enviar('Page.reload')
      await confirmarAcao(primeiro, '.progresso-page [role=alert]', 'API indisponível')
      assert.equal(await primeiro.avaliar('document.querySelectorAll(".progresso-page .treina-value").length'), 0)
      await primeiro.enviar('Network.setBlockedURLs', { urls: [] })
      await primeiro.clicar('.progresso-page button')
      await confirmarAcao(primeiro, '.progresso-page', '3 treinos')

      etapa = 'logout com sessões independentes'
      await primeiro.clicar('.shell-account button')
      await confirmarAcao(primeiro, '.shell-local-status', 'Modo local')
      await segundo.destino('inicio', roteiro.inicio)
      await confirmarAcao(segundo, '.home-page h1', 'Conta de teste')

      etapa = 'entradas independentes dos microfrontends'
      await primeiro.abrir('http://localhost:' + portas.react + '/')
      await confirmarAcao(primeiro, '.treino-catalogo h1', 'Seus treinos')
      await primeiro.abrir('http://localhost:' + portas.vue + '/')
      await confirmarAcao(primeiro, '.progresso-page h1', 'Seu progresso')
      assert.deepEqual(erros, [])
      console.log('Chrome: autenticação, importação, Perfil, sessão entre contextos, recarga, indisponibilidade, navegação responsiva e entradas independentes passaram.')
    } catch (erro) {
      const diagnosticos = await Promise.all([primeiro, segundo].map((contexto) => contexto.avaliar(`
        [...document.querySelectorAll('h1, [role=alert], [role=status]')].map(el => el.innerText)
      `).catch(() => [])))
      console.error('Etapa do navegador:', etapa, JSON.stringify(diagnosticos))
      if (erros.length) console.error('Erros na página:', erros.join('\n'))
      throw erro
    } finally {
      await primeiro.fecharContexto()
      await segundo.fecharContexto()
    }
  } finally {
    browser?.fechar()
    for (const processo of processos.reverse()) {
      if (!processo.pid || processo.exitCode !== null) continue

      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/PID', String(processo.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        })
      } else {
        processo.kill()
      }
    }
    await app.close()

    if (dirname(perfil) === temporario && basename(perfil).startsWith('treinaai-chrome-test-')) {
      await rm(perfil, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined)
    }
  }
}

testar().catch((erro) => {
  console.error(erro.message)
  process.exitCode = 1
})
