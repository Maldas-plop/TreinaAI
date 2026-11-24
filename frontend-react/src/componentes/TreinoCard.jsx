
import { ArrowRight, Clock, Dumbbell } from 'lucide-react'

function TreinoCard({ treino, ativo, desabilitado, onIniciar }) {
  return (
    <article className="treina-card treino-card">
      <div className="treina-row">
        <Dumbbell className="treino-icone" size={22} aria-hidden="true" />
        <span className="treina-kicker">{treino.categoria}</span>
      </div>
      <h2 className="treina-card-title">{treino.nome}</h2>
      <p className="treina-muted">{treino.descricao}</p>
      <div className="treina-row treino-detalhes treina-muted">
        <span><Clock size={16} aria-hidden="true" /> {treino.duracao ?? treino.estimativaMinutos + ' min'} estimados</span>
        <span>{treino.nivel}</span>
      </div>
      <button className="treina-button" type="button" disabled={desabilitado} onClick={onIniciar}>
        {ativo ? 'Retomar' : 'Iniciar'} <ArrowRight size={16} aria-hidden="true" />
      </button>
    </article>
  )
}

export default TreinoCard
