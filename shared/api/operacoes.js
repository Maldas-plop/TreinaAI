
const fonte = 'id titulo autores ano doi pmid url tipo resumo artigoIntegralDisponivel'
const treino = 'id versaoId nome categoria descricao nivel estimativaMinutos personalizado '
  + 'diaSemana foco '
  + 'fontes { ' + fonte + ' } aquecimento seguranca fundamentacao '
  + 'exercicios { posicao nome series repeticoes descanso instrucoes equipamentos }'
const sessao = 'id clienteSessaoId treinoId versaoTreinoId nome estado inicio termino duracaoSegundos exerciciosConcluidos totalExercicios posicoesConcluidas revisao'
const resumo = 'sessoes exercicios duracaoConhecidaSegundos sessoesComDuracao sessoesSemDuracao'

export function operacoes(consultar) {
  function mutar(nome, tipo, input) {
    return consultar(
      'mutation($input: ' + tipo + '!) { ' + nome + '(input: $input) { ' + sessao + ' } }',
      { input },
    ).then((dados) => dados[nome])
  }

  return {
    treinos: () => consultar('{ treinos { ' + treino + ' } }').then((dados) => dados.treinos),
    treino: (id, versaoId) => consultar(
      'query($id: ID!, $versaoId: ID) { treino(id: $id, versaoId: $versaoId) { ' + treino + ' } }',
      { id, versaoId },
    ).then((dados) => dados.treino),
    sessaoAtiva: () => consultar('{ sessaoAtiva { ' + sessao + ' } }').then((dados) => dados.sessaoAtiva),
    iniciar: (input) => mutar('iniciarSessao', 'IniciarSessaoInput', input),
    atualizar: (input) => mutar('atualizarExercicios', 'AtualizarExerciciosInput', input),
    concluir: (input) => mutar('concluirSessao', 'ConcluirSessaoInput', input),
    descartar: (input) => mutar('descartarSessao', 'DescartarSessaoInput', input),
    progresso: (fuso) => consultar(
      'query($fuso: String!) { progressoSemanal(fuso: $fuso) { inicio fim meta percentual resumo { '
        + resumo + ' } dias { data ' + resumo + ' } } }',
      { fuso },
    ).then((dados) => dados.progressoSemanal),
    relatorio: (periodo, fuso) => consultar(
      'query($periodo: PeriodoRelatorio!, $fuso: String!) { relatorio(periodo: $periodo, fuso: $fuso) { ' + resumo + ' } }',
      { periodo, fuso },
    ).then((dados) => dados.relatorio),
    historico: (periodo, fuso, after = null) => consultar(
      'query($periodo: PeriodoRelatorio!, $fuso: String!, $after: String) { '
        + 'historico(periodo: $periodo, fuso: $fuso, after: $after) { temProximaPagina cursor itens { ' + sessao + ' } } }',
      { periodo, fuso, after },
    ).then((dados) => dados.historico),
  }
}
