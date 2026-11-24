
<script setup>
import { ChartNoAxesCombined, Dumbbell } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { fusoAtual, resumoParaTela, sessaoParaTela } from '../../../shared/api/formatos.js'
import {
  dataDaSessao,
  duracaoDaSessao,
  filtrarHistorico,
  formatarDataCompleta,
  formatarDuracao,
  resumirSessoes,
  tempoConhecido,
} from '../../../shared/training/metrics.js'
import { consultaConta } from './consulta-conta.js'

const props = defineProps({
  dados: { type: Object, required: true },
  api: { type: Object, default: null },
})

const filtros = [
  { valor: 7, rotulo: 'Últimos 7 dias' },
  { valor: 30, rotulo: 'Últimos 30 dias' },
  { valor: null, rotulo: 'Histórico completo' },
]

const periodo = ref(7)
const maisSessoes = ref([])
const proxima = ref(null)
const carregandoMais = ref(false)
const erroMais = ref('')
let sequencia = 0

function periodoApi() {
  if (periodo.value === 7) return 'ULTIMOS_7_DIAS'
  if (periodo.value === 30) return 'ULTIMOS_30_DIAS'
  return 'COMPLETO'
}

const remoto = consultaConta(props.api, async () => {
  const fuso = fusoAtual()
  const filtro = periodoApi()
  const [pagina, totais] = await Promise.all([props.api.historico(filtro, fuso), props.api.relatorio(filtro, fuso)])
  return { pagina, totais: resumoParaTela(totais) }
})

watch(periodo, () => { void remoto.atualizar() })
watch(() => remoto.carregando.value, (carregando) => {
  if (!carregando) return
  sequencia += 1
  maisSessoes.value = []
  proxima.value = null
  erroMais.value = ''
  carregandoMais.value = false
})

const sessoes = computed(() => props.api
  ? [...(remoto.dados.value?.pagina.itens ?? []), ...maisSessoes.value].map(sessaoParaTela)
  : filtrarHistorico(props.dados.historico, periodo.value, props.dados.agora))
const resumo = computed(() => remoto.dados.value?.totais ?? resumirSessoes(sessoes.value))
const falha = computed(() => props.api ? remoto.erro.value : props.dados.erro && 'Não foi possível ler o histórico salvo neste navegador.')
const carregando = computed(() => props.api && remoto.carregando.value)
const temMais = computed(() => props.api && (proxima.value ?? remoto.dados.value?.pagina)?.temProximaPagina)

async function carregarMais() {
  const atual = proxima.value ?? remoto.dados.value?.pagina
  if (!atual?.cursor || carregandoMais.value) return

  const pedido = sequencia
  carregandoMais.value = true
  erroMais.value = ''
  try {
    const pagina = await props.api.historico(periodoApi(), fusoAtual(), atual.cursor)
    if (pedido !== sequencia) return
    maisSessoes.value = [...maisSessoes.value, ...pagina.itens]
    proxima.value = pagina
  } catch (falha) {
    if (pedido === sequencia) erroMais.value = falha.message
  } finally {
    if (pedido === sequencia) carregandoMais.value = false
  }
}

function descricaoDuracao(sessao) {
  const duracao = duracaoDaSessao(sessao)
  return duracao === null ? 'Duração não registrada' : formatarDuracao(duracao)
}
</script>

<template>
  <div class="treina-page relatorios-page">
    <header class="treina-stack">
      <span class="treina-row treina-kicker"><ChartNoAxesCombined :size="20" aria-hidden="true" /> Histórico de treino</span>
      <h1 class="treina-title">Relatórios</h1>
      <p class="treina-muted">Consulte as sessões concluídas por período.</p>
    </header>

    <div v-if="falha" class="treina-card">
      <p class="treina-error" role="alert">{{ falha }}</p>
      <button v-if="api" class="treina-button" type="button" @click="remoto.atualizar">Tentar novamente</button>
    </div>

    <template v-else>
      <div class="treina-row" role="group" aria-label="Período do relatório">
        <button
          v-for="filtro in filtros"
          :key="filtro.rotulo"
          class="treina-button treina-button--secondary"
          type="button"
          :aria-pressed="periodo === filtro.valor"
          @click="periodo = filtro.valor"
        >
          {{ filtro.rotulo }}
        </button>
      </div>

      <p v-if="carregando" class="treina-card" role="status">Carregando relatório…</p>
      <template v-else>
      <div class="treina-grid" aria-label="Totais do período" aria-live="polite">
        <article class="treina-card">
          <span class="treina-muted">Sessões concluídas</span>
          <strong class="treina-value">{{ resumo.sessoes }}</strong>
        </article>
        <article class="treina-card">
          <span class="treina-muted">Exercícios concluídos</span>
          <strong class="treina-value">{{ resumo.exercicios }}</strong>
        </article>
        <article class="treina-card">
          <span class="treina-muted">Tempo conhecido</span>
          <strong class="treina-value">{{ tempoConhecido(resumo) }}</strong>
          <small v-if="resumo.semDuracao" class="treina-muted">
            {{ resumo.semDuracao }} sem duração registrada
          </small>
        </article>
      </div>

      <section class="treina-card">
        <h2 class="treina-card-title">Treinos realizados</h2>
        <p v-if="!sessoes.length" class="treina-empty">Nenhum treino registrado neste período.</p>
        <ol v-else class="relatorios-lista">
          <li v-for="(sessao, indice) in sessoes" :key="sessao.id ?? indice" class="treina-row treina-row--between">
            <div class="treina-row">
              <Dumbbell :size="20" aria-hidden="true" />
              <div class="relatorios-sessao">
                <strong>{{ sessao.nome || 'Treino' }}</strong>
                <time :datetime="sessao.data">{{ formatarDataCompleta(dataDaSessao(sessao)) }}</time>
              </div>
            </div>
            <span class="treina-muted">{{ descricaoDuracao(sessao) }}</span>
          </li>
        </ol>
        <p v-if="erroMais" class="treina-error" role="alert">{{ erroMais }}</p>
        <button v-if="temMais" class="treina-button treina-button--secondary" type="button" :disabled="carregandoMais" @click="carregarMais">
          {{ carregandoMais ? 'Carregando…' : 'Carregar mais' }}
        </button>
      </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.relatorios-lista {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.relatorios-lista li {
  padding-block: var(--treina-space-3);
  border-block-start: var(--treina-border-width) solid var(--treina-color-border);
  font-size: 0.875rem;
}

.relatorios-lista svg {
  flex-shrink: 0;
  color: var(--treina-color-primary);
}

.relatorios-sessao {
  display: grid;
  gap: var(--treina-space-1);
  overflow-wrap: anywhere;
}

.relatorios-sessao time {
  color: var(--treina-color-text-muted);
}
</style>
