
const equipamentos = {
  halteres: 'Halteres',
  elasticos: 'Elásticos',
  colchonete: 'Colchonete',
  barra_fixa: 'Barra fixa',
  aparelhos: 'Aparelhos de academia',
  barra: 'Barra olímpica',
  anilhas: 'Anilhas',
  banco: 'Banco de musculação',
  polia: 'Polias e cabos',
  cardio_maquina: 'Equipamento cardiovascular',
  cadeira: 'Cadeira firme',
}

export function perfilParaApi(perfil) {
  const resultado = {}
  for (const campo of ['nome', 'objetivo', 'nivel', 'localTreino', 'limitacoes']) {
    if (typeof perfil[campo] === 'string') resultado[campo] = perfil[campo].trim() || null
  }
  for (const [campo, destino] of [['idade', 'idade'], ['peso', 'pesoKg'], ['diasTreino', 'diasTreino'], ['tempoTreino', 'tempoTreino']]) {
    const valor = perfil[campo]
    if (typeof valor === 'number' || (typeof valor === 'string' && valor.trim())) {
      const numero = Number(valor)
      if (Number.isFinite(numero)) resultado[destino] = numero
    }
  }
  if (Array.isArray(perfil.equipamentos)) {
    resultado.equipamentos = Object.keys(equipamentos).filter((codigo) => perfil.equipamentos.includes(equipamentos[codigo]))
  }
  return resultado
}

export function perfilParaTela(perfil) {
  return {
    ...perfil,
    peso: perfil.pesoKg,
    equipamentos: perfil.equipamentos?.map((codigo) => equipamentos[codigo]) ?? [],
  }
}

export const fusoAtual = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function resumoParaTela(resumo) {
  return {
    ...resumo,
    minutos: resumo.duracaoConhecidaSegundos / 60,
    duracoesConhecidas: resumo.sessoesComDuracao,
    semDuracao: resumo.sessoesSemDuracao,
  }
}

function dataLocal(texto) {
  const [ano, mes, dia] = texto.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

export function semanaParaTela(semana) {
  return {
    ...resumoParaTela(semana.resumo),
    inicio: dataLocal(semana.inicio),
    fim: dataLocal(semana.fim),
    dias: semana.dias.map((dia) => ({ ...resumoParaTela(dia), data: dataLocal(dia.data) })),
    meta: semana.meta,
    percentual: semana.percentual,
  }
}

export function sessaoParaTela(sessao) {
  return {
    ...sessao,
    data: sessao.termino,
    duracaoMinutos: sessao.duracaoSegundos === null ? null : sessao.duracaoSegundos / 60,
  }
}
