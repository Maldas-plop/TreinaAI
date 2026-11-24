
const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const dataCompleta = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

export function metaSemanal(perfil) {
  const dias = Number(perfil.diasTreino)
  return Number.isInteger(dias) && dias >= 1 && dias <= 7 ? dias : 5
}

export function percentualDaMeta(sessoes, meta) {
  return Math.round(sessoes / meta * 100)
}

export function dataDaSessao(registro) {
  if (typeof registro?.data !== 'string') return null

  const data = new Date(registro.data)
  return Number.isFinite(data.getTime()) ? data : null
}

export function duracaoDaSessao(registro) {
  const minutos = registro?.duracaoMinutos
  return Number.isFinite(minutos) && minutos >= 0 ? minutos : null
}

function inicioDoDia(data) {
  const inicio = new Date(data)
  inicio.setHours(0, 0, 0, 0)
  return inicio
}

function deslocarDias(data, quantidade) {
  const novaData = new Date(data)
  novaData.setDate(novaData.getDate() + quantidade)
  return novaData
}

function sessoesNoIntervalo(historico, inicio, fim) {
  return historico.filter((registro) => {
    const data = dataDaSessao(registro)
    return data !== null && (!inicio || data >= inicio) && data <= fim
  })
}

export function resumirSessoes(sessoes) {
  let duracoesConhecidas = 0
  let minutos = 0
  let exercicios = 0

  for (const sessao of sessoes) {
    if (Number.isInteger(sessao.exerciciosConcluidos) && sessao.exerciciosConcluidos >= 0) {
      exercicios += sessao.exerciciosConcluidos
    }

    const duracao = duracaoDaSessao(sessao)
    if (duracao !== null) {
      duracoesConhecidas += 1
      minutos += duracao
    }
  }

  return {
    sessoes: sessoes.length,
    exercicios,
    minutos,
    duracoesConhecidas,
    semDuracao: sessoes.length - duracoesConhecidas,
  }
}

export function resumirSemana(historico, agora = new Date()) {
  const hoje = inicioDoDia(agora)
  const inicio = deslocarDias(hoje, -((hoje.getDay() + 6) % 7))
  const sessoes = sessoesNoIntervalo(historico, inicio, agora)
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const data = deslocarDias(inicio, indice)
    const amanha = deslocarDias(data, 1)
    const doDia = sessoes.filter((sessao) => {
      const encerramento = dataDaSessao(sessao)
      return encerramento >= data && encerramento < amanha
    })

    return { data, ...resumirSessoes(doDia) }
  })

  return { inicio, fim: dias.at(-1).data, dias, ...resumirSessoes(sessoes) }
}

export function filtrarHistorico(historico, periodo, agora = new Date()) {
  const inicio = periodo ? deslocarDias(inicioDoDia(agora), 1 - periodo) : null
  return sessoesNoIntervalo(historico, inicio, agora)
    .sort((primeira, segunda) => dataDaSessao(segunda) - dataDaSessao(primeira))
}

export function formatarDuracao(minutos) {
  const segundos = Math.round(minutos * 60)
  if (segundos === 0) return '0 min'
  if (segundos < 60) return segundos + ' s'

  const resto = segundos % 60
  const texto = Math.floor(segundos / 60) + ' min'
  return resto === 0 ? texto : texto + ' ' + resto + ' s'
}

export function tempoConhecido(resumo) {
  return resumo.sessoes > 0 && resumo.duracoesConhecidas === 0
    ? 'Indisponível'
    : formatarDuracao(resumo.minutos)
}

export function formatarDataCurta(data) {
  return dataCurta.format(data)
}

export function formatarDataCompleta(data) {
  return dataCompleta.format(data)
}
