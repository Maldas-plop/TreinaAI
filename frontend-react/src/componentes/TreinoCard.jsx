
import { ArrowRight, Clock, Dumbbell } from 'lucide-react'

const niveis = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
}

function TreinoCard({ treino, ativo, desabilitado, onIniciar }) {
  return (
    <article className="treina-card treino-card">
      <div className="treina-row">
        <Dumbbell className="treino-icone" size={22} aria-hidden="true" />
        <span className="treina-kicker">
          {treino.personalizado ? 'Plano personalizado' : treino.categoria}
        </span>
      </div>
      <h2 className="treina-card-title">{treino.nome}</h2>
      <p className="treina-muted">{treino.descricao}</p>
      {treino.personalizado && (
        <p className="treina-kicker">
          {treino.diaSemana ? 'Dia ' + treino.diaSemana : 'Treino semanal'}
          {treino.foco ? ' · ' + treino.foco.replaceAll('_', ' ') : ''}
        </p>
      )}
      <div className="treina-row treino-detalhes treina-muted">
        <span><Clock size={16} aria-hidden="true" /> {treino.duracao ?? treino.estimativaMinutos + ' min'} estimados</span>
        <span>{niveis[treino.nivel] ?? treino.nivel}</span>
      </div>
      {treino.personalizado && treino.fontes?.length > 0 && (
        <details className="treino-fontes">
          <summary>{treino.fontes.length} fontes científicas recuperadas</summary>
          <ul>
            {treino.fontes.map((fonte) => (
              <li key={fonte.id}>
                <a href={fonte.url} target="_blank" rel="noreferrer">
                  {fonte.titulo}
                </a>
                <span className="treina-muted">{fonte.tipo}{fonte.ano ? ' · ' + fonte.ano : ''}</span>
                {fonte.resumo && (
                  <p className="treina-muted">
                    Resumo científico disponível. {fonte.artigoIntegralDisponivel
                      ? 'O Europe PMC indica texto integral aberto, acessível pelo link da fonte.'
                      : 'O texto integral não está indicado como aberto no Europe PMC.'}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {treino.fundamentacao && <p className="treina-muted">{treino.fundamentacao}</p>}
        </details>
      )}
      <button className="treina-button" type="button" disabled={desabilitado} onClick={onIniciar}>
        {ativo ? 'Retomar' : 'Iniciar'} <ArrowRight size={16} aria-hidden="true" />
      </button>
    </article>
  )
}

export default TreinoCard
