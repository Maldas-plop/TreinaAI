const assert = require('node:assert/strict')
const { test } = require('node:test')

test('cliente não reutiliza o token de outra conta após a rotação do cookie', async (t) => {
  const { criarCliente } = await import('../../shared/api/cliente.js')
  const dadosDaAba = new Map()
  t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    if (url.endsWith('/login')) {
      return Response.json({ usuarioId: 'conta-a', token: 'acesso-a', expiresIn: 600 })
    }
    if (url.endsWith('/usuarios/me')) {
      assert.equal(opcoes.headers.Authorization, 'Bearer acesso-a')
      return Response.json({ id: 'conta-a', email: 'a@example.test' })
    }
    if (url.endsWith('/renovar')) {
      return Response.json({ usuarioId: 'conta-b', token: 'acesso-b', expiresIn: 600 })
    }
    assert.ok(url.endsWith('/perfil/me'))
    assert.equal(opcoes.headers.Authorization, 'Bearer acesso-a')
    return Response.json({ mensagem: 'Sessão expirada.' }, { status: 401 })
  })

  const anterior = globalThis.window
  globalThis.window = {
    navigator: {},
    sessionStorage: {
      getItem: (chave) => dadosDaAba.get(chave) ?? null,
      setItem: (chave, valor) => dadosDaAba.set(chave, valor),
      removeItem: (chave) => dadosDaAba.delete(chave),
    },
    clearTimeout,
  }
  t.after(() => { globalThis.window = anterior })

  const cliente = criarCliente('http://localhost:3000')
  await cliente.entrar('a@example.test', 'Senha exclusiva do teste!')
  await assert.rejects(cliente.perfil(), { status: 401 })
  assert.equal(cliente.snapshot().modo, 'indisponivel')
  assert.equal(cliente.snapshot().usuario, null)
  assert.deepEqual([...dadosDaAba.values()], ['conta-a'])
})
