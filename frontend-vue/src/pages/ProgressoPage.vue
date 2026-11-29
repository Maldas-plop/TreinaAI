
<script setup>
import { CalendarDays, TrendingUp } from '@lucide/vue'
import { computed } from 'vue'
import { fusoAtual, semanaParaTela } from '../../../shared/api/formatos.js'
import {
  formatarDataCurta,
  formatarDuracao,
  metaSemanal,
  percentualDaMeta,
  resumirSemana,
  tempoConhecido,
} from '../../../shared/training/metrics.js'
import { consultaConta } from './consulta-conta.js'

const props = defineProps({
  dados: { type: Object, required: true },
  api: { type: Object, default: null },
})

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const remoto = consultaConta(props.api, async () => {
  const semana = semanaParaTela(await props.api.progresso(fusoAtual()))
  let planos = []
  try {
    const resposta = await props.api.planosPersonalizados()
    planos = resposta.dados ?? []
  } catch {
    // A métrica semanal continua útil mesmo se a consulta de ciclos falhar.
  }
  const ciclos = await Promise.all(planos.map(async (plano) => {
    try {
      return await props.api.progressoCiclo(plano.id)
    } catch {
      return null
    }
  }))
  return { semana, ciclos: ciclos.filter(Boolean) }
})
const resumo = computed(() => remoto.dados.value?.semana ?? resumirSemana(props.dados.historico, props.dados.agora))
const meta = computed(() => remoto.dados.value?.semana.meta ?? metaSemanal(props.dados.perfil))
const percentual = computed(() => remoto.dados.value?.semana.percentual ?? percentualDaMeta(resumo.value.sessoes, meta.value))
const falha = computed(() => props.api ? remoto.erro.value : props.dados.erro && 'Não foi possível ler o histórico salvo neste navegador.')
const aguardando = computed(() => props.api && !remoto.dados.value)
const maiorDuracao = computed(() => Math.max(1 / 60, ...resumo.value.dias.map((dia) => dia.minutos)))

function altura(dia) {
  return dia.minutos / maiorDuracao.value * 100 + '%'
}

function rotulo(dia) {
  if (!dia.sessoes) return 'Sem treino'
  if (!dia.duracoesConhecidas) return 'Sem duração'
  return formatarDuracao(dia.minutos)
}
</script>

<template>
  <div class="treina-page progresso-page">
    <header class="treina-stack">
      <span class="treina-row treina-kicker"><TrendingUp :size="20" aria-hidden="true" /> Seu desempenho</span>
      <h1 class="treina-title">Seu progresso</h1>
      <p v-if="!aguardando" class="treina-muted">Semana atual · {{ formatarDataCurta(resumo.inicio) }} a {{ formatarDataCurta(resumo.fim) }}</p>
    </header>

    <div v-if="falha" class="treina-card">
      <p class="treina-error" role="alert">{{ falha }}</p>
      <button v-if="api" class="treina-button" type="button" @click="remoto.atualizar">Tentar novamente</button>
    </div>

    <p v-else-if="aguardando" class="treina-card" role="status">Carregando progresso…</p>

    <template v-else>
      <div class="treina-grid" aria-label="Resumo semanal">
        <article class="treina-card">
          <span class="treina-muted">Treinos concluídos</span>
          <strong class="treina-value">{{ resumo.sessoes }}</strong>
        </article>
        <article class="treina-card">
          <span class="treina-muted">Tempo de treino</span>
          <strong class="treina-value">{{ tempoConhecido(resumo) }}</strong>
          <small v-if="resumo.semDuracao" class="treina-muted">
            {{ resumo.semDuracao }} sem duração registrada
          </small>
        </article>
        <article class="treina-card">
          <span class="treina-muted">Meta semanal</span>
          <strong class="treina-value">{{ meta }} {{ meta === 1 ? 'treino' : 'treinos' }}</strong>
        </article>
      </div>

      <section class="treina-card">
        <div class="treina-row treina-row--between">
          <h2 class="treina-card-title">Conclusão da meta</h2>
          <strong>{{ percentual }}%</strong>
        </div>
        <progress
          class="treina-progress"
          :value="Math.min(resumo.sessoes, meta)"
          :max="meta"
          aria-label="Progresso da meta semanal"
        />
        <p v-if="!resumo.sessoes" class="treina-empty">Nenhum treino concluído nesta semana.</p>
        <p v-else class="treina-muted">{{ resumo.sessoes }} de {{ meta }} treinos planejados.</p>
      </section>

      <section v-if="remoto.dados?.ciclos?.length" class="treina-stack" aria-labelledby="ciclos-progresso-titulo">
        <h2 id="ciclos-progresso-titulo" class="treina-card-title">Ciclos em andamento</h2>
        <article v-for="ciclo in remoto.dados.ciclos" :key="ciclo.id" class="treina-card">
          <div class="treina-row treina-row--between">
            <h3 class="treina-card-title">{{ ciclo.nome }}</h3>
            <span v-if="ciclo.semanaAtual">Semana {{ ciclo.semanaAtual }} de {{ ciclo.duracaoSemanas }}</span>
          </div>
          <p class="treina-muted">
            {{ ciclo.sessoesRealizadas }} sessões concluídas
            <span v-if="ciclo.sessoesPlanejadas !== null"> de {{ ciclo.sessoesPlanejadas }} previstas no ciclo</span>
          </p>
          <progress v-if="ciclo.percentualAdesao !== null" class="treina-progress"
            :value="ciclo.percentualAdesao" max="100" :aria-label="`Adesão ao ciclo ${ciclo.nome}`" />
          <small v-if="ciclo.faseAtual" class="treina-muted">Fase: {{ ciclo.faseAtual.objetivo }}</small>
        </article>
      </section>

      <figure class="treina-card progresso-grafico">
        <figcaption class="treina-stack">
          <h2 class="treina-card-title treina-row">
            <CalendarDays :size="20" aria-hidden="true" /> Atividade por dia
          </h2>
          <p class="treina-muted">As barras mostram o tempo registrado. O ponto indica um dia com treino.</p>
        </figcaption>
        <ol class="progresso-dias" aria-label="Dias da semana atual">
          <li v-for="(dia, indice) in resumo.dias" :key="diasSemana[indice]" class="progresso-dia">
            <div class="progresso-coluna" aria-hidden="true">
              <span class="progresso-barra" :style="{ height: altura(dia) }"></span>
            </div>
            <span class="progresso-dia-nome" :data-atividade="dia.sessoes > 0">{{ diasSemana[indice] }}</span>
            <span class="progresso-dia-valor">{{ rotulo(dia) }}</span>
            <span v-if="dia.sessoes" class="progresso-dia-valor">{{ dia.sessoes }} {{ dia.sessoes === 1 ? 'sessão' : 'sessões' }}</span>
          </li>
        </ol>
      </figure>
    </template>
  </div>
</template>

<style scoped>
.progresso-grafico {
  margin: 0;
}

.progresso-dias {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: clamp(2px, 1vw, var(--treina-space-2));
  margin: var(--treina-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.progresso-dia {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: var(--treina-space-1);
  text-align: center;
}

.progresso-coluna {
  display: flex;
  width: min(22px, 80%);
  height: clamp(54px, 12vw, 100px);
  align-items: end;
  border-radius: var(--treina-radius-sm);
  background: var(--treina-color-surface-raised);
}

.progresso-barra {
  width: 100%;
  border-radius: inherit;
  background: var(--treina-color-primary);
}

.progresso-dia-nome {
  font-size: 0.75rem;
  font-weight: 700;
}

.progresso-dia-nome::before {
  display: block;
  width: 6px;
  height: 6px;
  margin: var(--treina-space-1) auto;
  border-radius: 50%;
  background: var(--treina-color-border);
  content: '';
}

.progresso-dia-nome[data-atividade='true']::before {
  background: var(--treina-color-primary);
}

.progresso-dia-valor {
  color: var(--treina-color-text-muted);
  font-size: 0.6875rem;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
</style>
