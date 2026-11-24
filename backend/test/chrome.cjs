
const { once } = require('node:events')
const { setTimeout: pausa } = require('node:timers/promises')

async function aguardar(verificar, descricao, timeout = 35_000) {
  const limite = Date.now() + timeout
  while (Date.now() < limite) {
    try {
      const resultado = await verificar()
      if (resultado) return resultado
    } catch {
      // Vite e a navegação podem estar inicializando.
    }
    await pausa(100)
  }
  throw new Error('Tempo excedido: ' + descricao)
}

async function conectar(url) {
  const socket = new WebSocket(url)
  await once(socket, 'open', { signal: AbortSignal.timeout(5000) })

  const pendentes = new Map()
  const eventos = new Map()
  let id = 0
  socket.addEventListener('message', (evento) => {
    const mensagem = JSON.parse(evento.data)
    if (mensagem.id) {
      const pedido = pendentes.get(mensagem.id)
      if (!pedido) return

      pendentes.delete(mensagem.id)
      clearTimeout(pedido.timer)
      if (mensagem.error) pedido.reject(new Error(mensagem.error.message))
      else pedido.resolve(mensagem.result)
      return
    }

    eventos.get(mensagem.method)?.(mensagem.params)
  })

  function enviar(method, params = {}) {
    const pedido = ++id
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendentes.delete(pedido)
        reject(new Error('Chrome não respondeu: ' + method))
      }, 8000)
      pendentes.set(pedido, { resolve, reject, timer })
      socket.send(JSON.stringify({ id: pedido, method, params }))
    })
  }

  return {
    enviar,
    on: (nome, fn) => eventos.set(nome, fn),
    fechar: () => socket.close(),
  }
}

async function criarContexto(chrome, porta) {
  const { browserContextId } = await chrome.enviar('Target.createBrowserContext')
  const { targetId } = await chrome.enviar('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  })

  const alvo = await aguardar(async () => {
    const resposta = await fetch('http://127.0.0.1:' + porta + '/json/list')
    return (await resposta.json()).find(({ id }) => id === targetId)
  }, 'contexto independente do Chrome')

  const contexto = await conectar(alvo.webSocketDebuggerUrl)
  await contexto.enviar('Page.enable')
  await contexto.enviar('Runtime.enable')
  await contexto.enviar('Network.enable')

  async function avaliar(expression) {
    const { result, exceptionDetails } = await contexto.enviar('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails) throw new Error(result.description ?? 'Falha na avaliação do DOM.')
    return result.value
  }

  return {
    ...contexto,
    avaliar,
    async abrir(url) {
      await contexto.enviar('Page.navigate', { url })
    },
    elemento(seletor) {
      return aguardar(() => avaliar('Boolean(document.querySelector(' + JSON.stringify(seletor) + '))'), seletor)
    },
    clicar(seletor) {
      return avaliar('document.querySelector(' + JSON.stringify(seletor) + ').click()')
    },
    async destino(id, seletor) {
      await this.clicar('.shell-nav a[href="#/' + id + '"]')
      await this.elemento(seletor)
    },
    async preencher(seletor, valor, tipo = 'input') {
      return avaliar(`
        (() => {
          const campo = document.querySelector(${JSON.stringify(seletor)})
          const prototipo = Object.getPrototypeOf(campo)
          Object.getOwnPropertyDescriptor(prototipo, 'value').set.call(campo, ${JSON.stringify(valor)})
          campo.dispatchEvent(new Event(${JSON.stringify(tipo === 'select' ? 'change' : 'input')}, { bubbles: true }))
        })()
      `)
    },
    texto(seletor) {
      return avaliar('document.querySelector(' + JSON.stringify(seletor) + ')?.innerText')
    },
    async fecharContexto() {
      contexto.fechar()
      await chrome.enviar('Target.disposeBrowserContext', { browserContextId })
    },
  }
}

module.exports = { aguardar, conectar, criarContexto }
