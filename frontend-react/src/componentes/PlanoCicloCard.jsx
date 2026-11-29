import { ArrowRight, CalendarDays, Clock3, MapPin } from 'lucide-react'

const nomesLocais = {
  casa: 'Casa',
  academia: 'Academia',
  ar_livre: 'Ar livre',
}

const nomesGrupos = {
  peitoral: 'Peitoral',
  costas: 'Costas',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  ombros: 'Ombros',
  antebracos: 'Antebraços',
  quadriceps: 'Quadríceps',
  posteriores_coxa: 'Posteriores de coxa',
  gluteos: 'Glúteos',
  panturrilhas: 'Panturrilhas',
  abdomen: 'Abdômen e tronco',
  mobilidade: 'Mobilidade',
  cardiovascular: 'Condicionamento cardiovascular',
}

function PlanoCicloCard({ plano, treinos, progresso, onIniciar, desabilitado }) {
  const sessoes = (plano.dias ?? []).map((item) => ({
    ...item.dia,
    treino: treinos.find((treino) => Number(treino.id) === Number(item.treinoId)),
  }))
  const fase = progresso?.faseAtual

  return (
    <article className="treina-card plano-ciclo-card">
      <header className="treina-stack">
        <span className="treina-kicker">Ciclo de {plano.duracaoSemanas ?? 'duração anterior'} semanas</span>
        <h3 className="treina-card-title">{plano.nome}</h3>
        <p className="treina-muted">{plano.objetivoCiclo ?? 'Plano personalizado salvo'}</p>
        <div className="treina-row treina-muted">
          <CalendarDays size={17} aria-hidden="true" />
          <span>
            {progresso?.semanaAtual
              ? `Semana ${progresso.semanaAtual} de ${plano.duracaoSemanas}`
              : `${sessoes.length} sessões na semana modelo`}
          </span>
          {progresso?.percentualAdesao !== null && progresso?.percentualAdesao !== undefined && (
            <span>{progresso.percentualAdesao}% de adesão</span>
          )}
        </div>
        {fase && <p className="treina-muted">Fase atual: {fase.objetivo}</p>}
      </header>

      {progresso?.limitacao && <p className="treina-muted">{progresso.limitacao}</p>}

      <div className="treina-stack">
        {sessoes.map((sessao, indice) => (
          <section className="plano-ciclo-sessao" key={sessao.treinoId ?? indice}>
            <div className="treina-row treina-row--between">
              <div>
                <h4 className="treina-card-title">Dia {sessao.diaSemana}: {sessao.titulo}</h4>
                <p className="treina-muted">{sessao.foco} · {sessao.exercicios?.length ?? 0} exercícios</p>
              </div>
              {sessao.treino && (
                <button
                  className="treina-button treina-button--secondary"
                  type="button"
                  disabled={desabilitado}
                  onClick={() => onIniciar(sessao.treino)}
                >
                  Iniciar <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="treina-row treina-muted">
              <span><MapPin size={15} aria-hidden="true" /> {nomesLocais[sessao.local] ?? sessao.local}</span>
              <span><Clock3 size={15} aria-hidden="true" /> {sessao.estimativaMinutos} min</span>
            <span>{sessao.gruposMusculares?.map((grupo) => nomesGrupos[grupo] ?? grupo).join(', ')}</span>
            </div>
          </section>
        ))}
      </div>

      {plano.fontes?.length > 0 && (
        <details className="treino-fontes">
          <summary>{plano.fontes.length} referências recuperadas no Europe PMC</summary>
          <ul>
            {plano.fontes.map((fonte) => (
              <li key={fonte.id}>
                <a href={fonte.url} target="_blank" rel="noreferrer">{fonte.titulo}</a>
                <span className="treina-muted">
                  {fonte.tipo}{fonte.ano ? ` · ${fonte.ano}` : ''}
                  {fonte.resumo ? ' · Resumo disponível' : ' · Sem resumo disponível'}
                </span>
              </li>
            ))}
          </ul>
          <p className="treina-muted">As referências contextualizam o plano e não representam validação clínica individual.</p>
        </details>
      )}
    </article>
  )
}

export default PlanoCicloCard
