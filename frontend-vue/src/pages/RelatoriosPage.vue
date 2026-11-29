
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

const acaoProgressao = {
  progredir: 'Considerar progressão pequena',
  manter: 'Manter e reavaliar',
  reduzir: 'Reduzir o estímulo',
  avaliacao_profissional: 'Interromper progressão e procurar orientação',
}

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
  let planos = []
  try {
    const resposta = await props.api.planosPersonalizados()
    planos = resposta.dados ?? []
  } catch {
    // A listagem de sessões e os totais permanecem disponíveis sem relatórios de ciclo.
  }
  const ciclos = await Promise.all(planos.map(async (plano) => {
    try {
      return await props.api.relatorioCiclo(plano.id)
    } catch {
      return null
    }
  }))
  return { pagina, totais: resumoParaTela(totais), ciclos: ciclos.filter(Boolean) }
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
      <section v-if="remoto.dados?.ciclos?.length" class="treina-stack" aria-labelledby="comparacao-ciclos-titulo">
        <h2 id="comparacao-ciclos-titulo" class="treina-card-title">Evolução dos ciclos personalizados</h2>
        <div class="treina-card relatorios-ciclos-tabela" role="table" aria-label="Comparação entre ciclos">
          <div class="relatorios-ciclos-linha relatorios-ciclos-linha--cabecalho" role="row">
            <strong role="columnheader">Ciclo</strong>
            <strong role="columnheader">Sessões</strong>
            <strong role="columnheader">Exercícios concluídos</strong>
            <strong role="columnheader">Volume registrado</strong>
          </div>
          <div v-for="ciclo in remoto.dados.ciclos" :key="'comparacao:' + ciclo.planoId"
            class="relatorios-ciclos-linha" role="row">
            <span role="cell">{{ ciclo.nome }}</span>
            <span role="cell">{{ ciclo.sessoesRealizadas }}</span>
            <span role="cell">{{ ciclo.exerciciosConcluidos }}</span>
            <span role="cell">{{ ciclo.volumeCargaRepeticoes || 'Sem registro' }}</span>
          </div>
        </div>
        <article v-for="ciclo in remoto.dados.ciclos" :key="ciclo.planoId" class="treina-card">
          <h3 class="treina-card-title">{{ ciclo.nome }}</h3>
          <div class="treina-grid">
            <div><span class="treina-muted">Sessões</span><strong class="treina-value">{{ ciclo.sessoesRealizadas }}</strong></div>
            <div><span class="treina-muted">Exercícios concluídos</span><strong class="treina-value">{{ ciclo.exerciciosConcluidos }}</strong></div>
            <div><span class="treina-muted">Volume carga × repetições registrado</span>
              <strong class="treina-value">{{ ciclo.volumeCargaRepeticoes || 'Sem registro' }}</strong></div>
          </div>
          <p v-if="ciclo.esforcoMedio !== null" class="treina-muted">
            RPE médio registrado: {{ Number(ciclo.esforcoMedio).toFixed(1) }}
          </p>
          <p v-if="ciclo.recuperacaoMedia !== null" class="treina-muted">
            Recuperação média registrada: {{ Number(ciclo.recuperacaoMedia).toFixed(1) }} de 5
          </p>
          <p v-if="ciclo.duracaoEfetivaSegundos !== null" class="treina-muted">
            Duração das séries registradas: {{ formatarDuracao(ciclo.duracaoEfetivaSegundos / 60) }}
          </p>
          <p v-if="ciclo.dificuldadeMedia !== null" class="treina-muted">
            Dificuldade média registrada: {{ Number(ciclo.dificuldadeMedia).toFixed(1) }} de 5
          </p>
          <p class="treina-muted">{{ ciclo.limitacao }}</p>
          <ul v-if="ciclo.comparacaoPorExercicio?.length" class="treina-stack">
            <li v-for="exercicio in ciclo.comparacaoPorExercicio" :key="exercicio.codigo">
              <strong>{{ exercicio.nome || exercicio.codigo }}</strong>
              <span class="treina-muted">
                Repetições: {{ exercicio.repeticoesPeriodoInicial ?? '—' }} → {{ exercicio.repeticoesPeriodoRecente ?? '—' }};
                carga máxima: {{ exercicio.cargaPeriodoInicial ?? '—' }} → {{ exercicio.cargaPeriodoRecente ?? '—' }} kg.
              </span>
            </li>
          </ul>
          <section v-if="ciclo.recomendacoes?.length" class="treina-stack" aria-label="Orientações determinísticas de progressão">
            <h4>Possibilidades para reavaliar</h4>
            <ul>
              <li v-for="recomendacao in ciclo.recomendacoes" :key="recomendacao.codigo">
                <strong>{{ recomendacao.codigo }}:</strong>
                {{ acaoProgressao[recomendacao.acao] }}.
                {{ recomendacao.justificativa }}
              </li>
            </ul>
            <p class="treina-muted">São sugestões baseadas apenas nos registros disponíveis; não alteram o plano automaticamente.</p>
          </section>
        </article>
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

.relatorios-ciclos-tabela {
  overflow-x: auto;
}

.relatorios-ciclos-linha {
  display: grid;
  min-width: 620px;
  grid-template-columns: minmax(180px, 2fr) repeat(3, minmax(120px, 1fr));
  gap: var(--treina-space-3);
  padding-block: var(--treina-space-3);
  border-block-start: var(--treina-border-width) solid var(--treina-color-border);
}

.relatorios-ciclos-linha--cabecalho {
  border-block-start: 0;
  color: var(--treina-color-text-muted);
  font-size: 0.875rem;
}
</style>
