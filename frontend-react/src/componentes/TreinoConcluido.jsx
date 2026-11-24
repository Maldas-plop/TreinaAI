
import { ArrowLeft, CircleCheck } from 'lucide-react'
import { formatarDataCompleta, formatarDuracao } from '../../../shared/training/metrics.js'
import BarraProgresso from './BarraProgresso.jsx'

function TreinoConcluido({ registro, erro, onVoltar }) {
  return (
    <div className="treina-page treino-concluido">
      <header className="treina-stack">
        <span className="treina-kicker treina-row">
          <CircleCheck size={22} aria-hidden="true" /> Treino concluído
        </span>
        <h1 className="treina-title">Parabéns!</h1>
        <p className="treina-muted">{registro.nome} foi salvo no histórico.</p>
      </header>

      <div className="treina-grid">
        <article className="treina-card">
          <span className="treina-muted">Duração da sessão</span>
          <strong className="treina-value">{formatarDuracao(registro.duracaoMinutos)}</strong>
        </article>
        <article className="treina-card">
          <span className="treina-muted">Conclusão</span>
          <time dateTime={registro.data}>{formatarDataCompleta(new Date(registro.data))}</time>
        </article>
      </div>

      <BarraProgresso concluidos={registro.exerciciosConcluidos} total={registro.totalExercicios} />

      {erro && <p className="treina-error" role="alert">{erro}</p>}
      <button type="button" className="treina-button" onClick={onVoltar}>
        <ArrowLeft size={18} aria-hidden="true" /> Voltar aos treinos
      </button>
    </div>
  )
}

export default TreinoConcluido
