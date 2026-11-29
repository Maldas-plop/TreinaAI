
import { Check, Circle, Save } from 'lucide-react'
import { useState } from 'react'

function criarSerie(numero) {
  return {
    numero,
    repeticoesRealizadas: '',
    duracaoRealizadaSegundos: '',
    cargaKg: '',
    rpe: '',
    rir: '',
    dificuldade: '',
    concluida: true,
    dor: false,
  }
}

function ExercicioCard({ exercicio, index, concluido, desabilitado, onAlternar, onSalvarDesempenho }) {
  const [series, setSeries] = useState(() => Array.from(
    { length: exercicio.series },
    (_, indice) => criarSerie(indice + 1),
  ))
  const [salvo, setSalvo] = useState(false)
  const repeticoes = exercicio.repeticoes.endsWith('segundos')
    ? exercicio.repeticoes
    : exercicio.repeticoes + ' repetições'
  const Icone = concluido ? Check : Circle

  function atualizarSerie(indice, campo, valor) {
    setSalvo(false)
    setSeries((atuais) => atuais.map((serie, posicao) => (
      posicao === indice ? { ...serie, [campo]: valor } : serie
    )))
  }

  async function salvarDesempenho() {
    const dados = series.map((serie) => ({
      numero: serie.numero,
      repeticoesRealizadas: serie.repeticoesRealizadas === '' ? undefined : Number(serie.repeticoesRealizadas),
      duracaoRealizadaSegundos: serie.duracaoRealizadaSegundos === ''
        ? undefined
        : Number(serie.duracaoRealizadaSegundos),
      cargaKg: serie.cargaKg === '' ? undefined : Number(serie.cargaKg),
      rpe: serie.rpe === '' ? undefined : Number(serie.rpe),
      rir: serie.rir === '' ? undefined : Number(serie.rir),
      dificuldade: serie.dificuldade === '' ? undefined : Number(serie.dificuldade),
      concluida: serie.concluida,
      dor: serie.dor,
    }))
    await onSalvarDesempenho(dados)
    setSalvo(true)
  }

  return (
    <article className="treina-card exercicio-card" data-concluido={concluido}>
      <h3 className="treina-card-title">{index + 1}. {exercicio.nome}</h3>
      <dl className="treina-row exercicio-detalhes">
        <div><dt>Séries</dt><dd>{exercicio.series}</dd></div>
        <div><dt>Por série</dt><dd>{repeticoes}</dd></div>
        <div><dt>Descanso</dt><dd>{exercicio.descanso}</dd></div>
      </dl>
      {exercicio.instrucoes && <p className="treina-muted">{exercicio.instrucoes}</p>}
      {exercicio.preventivas && <p className="treina-muted">Cuidados: {exercicio.preventivas}</p>}
      <details className="exercicio-registro">
        <summary>Registrar desempenho por série</summary>
        <div className="treina-stack">
          {series.map((serie, indice) => (
            <fieldset className="treina-card exercicio-serie" key={serie.numero}>
              <legend>Série {serie.numero}</legend>
              {exercicio.tipoExecucao === 'duracao' ? (
                <label className="treina-field">
                  <span>Duração realizada (segundos)</span>
                  <input className="treina-input" type="number" min="0" max="7200"
                    value={serie.duracaoRealizadaSegundos}
                    onChange={(evento) => atualizarSerie(indice, 'duracaoRealizadaSegundos', evento.target.value)} />
                </label>
              ) : (
                <label className="treina-field">
                  <span>Repetições realizadas</span>
                  <input className="treina-input" type="number" min="0" max="100"
                    value={serie.repeticoesRealizadas}
                    onChange={(evento) => atualizarSerie(indice, 'repeticoesRealizadas', evento.target.value)} />
                </label>
              )}
              <label className="treina-field">
                <span>Carga (kg), se aplicável</span>
                <input className="treina-input" type="number" min="0" max="1000" step="0.25"
                  value={serie.cargaKg}
                  onChange={(evento) => atualizarSerie(indice, 'cargaKg', evento.target.value)} />
              </label>
              <div className="treina-row">
                <label className="treina-field">
                  <span>RPE</span>
                  <input className="treina-input" type="number" min="1" max="10" step="0.5"
                    value={serie.rpe}
                    disabled={serie.rir !== ''}
                    onChange={(evento) => atualizarSerie(indice, 'rpe', evento.target.value)} />
                </label>
                <label className="treina-field">
                  <span>RIR</span>
                  <input className="treina-input" type="number" min="0" max="10"
                    value={serie.rir}
                    disabled={serie.rpe !== ''}
                    onChange={(evento) => atualizarSerie(indice, 'rir', evento.target.value)} />
                </label>
                <label className="treina-field">
                  <span>Dificuldade (1–5)</span>
                  <input className="treina-input" type="number" min="1" max="5"
                    value={serie.dificuldade}
                    onChange={(evento) => atualizarSerie(indice, 'dificuldade', evento.target.value)} />
                </label>
              </div>
              <label className="treina-choice">
                <input type="checkbox" checked={serie.dor}
                  onChange={(evento) => atualizarSerie(indice, 'dor', evento.target.checked)} />
                <span>Relatei dor ou desconforto nesta série</span>
              </label>
            </fieldset>
          ))}
          <button className="treina-button treina-button--secondary" type="button"
            disabled={desabilitado} onClick={salvarDesempenho}>
            <Save size={17} aria-hidden="true" /> {salvo ? 'Desempenho salvo' : 'Salvar desempenho'}
          </button>
        </div>
      </details>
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
