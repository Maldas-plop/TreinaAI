
<script setup>
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import { lerHistorico, lerPerfil, observarDados } from '../../shared/training/storage.js'
import ProgressoPage from './pages/ProgressoPage.vue'
import RelatoriosPage from './pages/RelatoriosPage.vue'

const props = defineProps({
  pagina: { type: String, default: 'progresso' },
  api: { type: Object, default: null },
})

function lerDados() {
  const historico = lerHistorico()
  return {
    historico: historico.dados,
    perfil: lerPerfil().dados,
    erro: historico.erro,
    agora: new Date(),
  }
}

const dados = shallowRef(props.api ? { historico: [], perfil: {}, erro: false, agora: new Date() } : lerDados())
const paginaAtiva = computed(() => props.pagina === 'relatorios' ? RelatoriosPage : ProgressoPage)
let pararObservacao
let relogio

function atualizar() {
  dados.value = lerDados()
}

onMounted(() => {
  if (props.api) return
  pararObservacao = observarDados(atualizar)
  relogio = window.setInterval(atualizar, 60_000)
})

onUnmounted(() => {
  pararObservacao?.()
  window.clearInterval(relogio)
})
</script>

<template>
  <div class="painel-treinos">
    <KeepAlive>
      <component :is="paginaAtiva" :dados="dados" :api="api" />
    </KeepAlive>
  </div>
</template>

<style scoped>
.painel-treinos {
  width: 100%;
  max-width: 1120px;
  box-sizing: border-box;
  margin-inline: auto;
}

:global(#app > .painel-treinos) {
  padding: clamp(16px, 3vw, 40px);
}
</style>
