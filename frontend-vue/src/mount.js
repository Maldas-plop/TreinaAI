
import { createApp, h, markRaw, ref } from 'vue'
import App from './App.vue'

export function mount(elemento, paginaInicial = 'progresso', cliente = null) {
  const pagina = ref(paginaInicial)
  const api = cliente ? markRaw(cliente) : null
  const app = createApp({
    render: () => h(App, { pagina: pagina.value, api }),
  })

  app.mount(elemento)

  function desmontar() {
    app.unmount()
  }

  desmontar.atualizarPagina = (destino) => {
    pagina.value = destino
  }

  return desmontar
}
