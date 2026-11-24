
import { onMounted, onUnmounted, shallowRef } from 'vue'

export function consultaConta(api, consultar) {
  const dados = shallowRef(null)
  const erro = shallowRef('')
  const carregando = shallowRef(Boolean(api))
  let parar
  let geracao = 0

  async function atualizar() {
    if (!api) return

    const pedido = ++geracao
    carregando.value = true
    erro.value = ''

    try {
      const resultado = await consultar()
      if (pedido === geracao) dados.value = resultado
    } catch (falha) {
      if (pedido === geracao) erro.value = falha.message
    } finally {
      if (pedido === geracao) carregando.value = false
    }
  }

  onMounted(() => {
    if (!api) return

    let revisao = api.snapshot().revisao
    parar = api.observar(() => {
      const proxima = api.snapshot().revisao
      if (proxima === revisao) return

      revisao = proxima
      void atualizar()
    })
    void atualizar()
  })

  onUnmounted(() => {
    geracao += 1
    parar?.()
  })

  return { dados, erro, carregando, atualizar }
}
