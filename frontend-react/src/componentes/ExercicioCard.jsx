
import { Check, Circle } from 'lucide-react'

function ExercicioCard({ exercicio, index, concluido, desabilitado, onAlternar }) {
  const repeticoes = exercicio.repeticoes.endsWith('segundos')
    ? exercicio.repeticoes
    : exercicio.repeticoes + ' repetições'
  const Icone = concluido ? Check : Circle

  return (
    <article className="treina-card exercicio-card" data-concluido={concluido}>
      <h3 className="treina-card-title">{index + 1}. {exercicio.nome}</h3>
      <dl className="treina-row exercicio-detalhes">
        <div><dt>Séries</dt><dd>{exercicio.series}</dd></div>
        <div><dt>Por série</dt><dd>{repeticoes}</dd></div>
        <div><dt>Descanso</dt><dd>{exercicio.descanso}</dd></div>
      </dl>
      {exercicio.instrucoes && <p className="treina-muted">{exercicio.instrucoes}</p>}
      <button
        className="treina-button treina-button--secondary exercicio-concluir"
        type="button"
        aria-pressed={concluido}
        aria-label={'Conclusão de ' + exercicio.nome}
        disabled={desabilitado}
        onClick={onAlternar}
      >
        <Icone size={18} aria-hidden="true" />
        {concluido ? 'Concluído' : 'Marcar como concluído'}
      </button>
    </article>
  )
}

export default ExercicioCard
