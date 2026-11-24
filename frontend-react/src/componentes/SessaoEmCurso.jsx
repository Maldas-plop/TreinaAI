
import { ArrowLeft, Check, Clock } from 'lucide-react'
import { formatarDataCompleta } from '../../../shared/training/metrics.js'
import BarraProgresso from './BarraProgresso.jsx'
import ExercicioCard from './ExercicioCard.jsx'

function SessaoEmCurso({
  treino, lista, sessao, concluidos, salvando, erro,
  onVoltar, onAlternar, onFinalizar,
}) {
  return (
    <div className="treina-page treino-sessao">
      <button className="treina-button treina-button--secondary" type="button" onClick={onVoltar}>
        <ArrowLeft size={18} aria-hidden="true" /> Ver catálogo
      </button>

      <header className="treina-stack">
        <span className="treina-kicker">Sessão em andamento</span>
        <h1 className="treina-title">{treino.nome}</h1>
        <p className="treina-muted">{treino.descricao}</p>
        {treino.aquecimento && (
          <p className="treina-card treino-orientacao">
            <strong>Aquecimento:</strong> {treino.aquecimento}
          </p>
        )}
        {treino.seguranca?.length > 0 && (
          <ul className="treino-orientacoes treina-muted" aria-label="Orientações de segurança">
            {treino.seguranca.map((orientacao) => <li key={orientacao}>{orientacao}</li>)}
          </ul>
        )}
        <p className="treina-row treina-muted">
          <Clock size={18} aria-hidden="true" />
          <span>Início em <time dateTime={sessao.inicio}>{formatarDataCompleta(new Date(sessao.inicio))}</time></span>
        </p>
      </header>

      <BarraProgresso concluidos={concluidos.size} total={lista.length} />

      <section className="treina-stack" aria-label="Exercícios da sessão">
        {lista.map((exercicio, indice) => {
          const posicao = exercicio.posicao ?? indice
          return (
            <ExercicioCard
              key={posicao}
              exercicio={exercicio}
              index={indice}
              concluido={concluidos.has(posicao)}
              desabilitado={salvando}
              onAlternar={() => onAlternar(posicao)}
            />
          )
        })}
      </section>

      {erro && <p className="treina-error" role="alert">{erro}</p>}
      <div className="treina-stack">
        {concluidos.size < lista.length && (
          <p className="treina-muted">Conclua todos os exercícios para finalizar.</p>
        )}
        <button className="treina-button" type="button" disabled={salvando || concluidos.size < lista.length} onClick={onFinalizar}>
          <Check size={18} aria-hidden="true" /> {salvando ? 'Salvando sessão…' : 'Finalizar treino'}
        </button>
      </div>
    </div>
  )
}

export default SessaoEmCurso
