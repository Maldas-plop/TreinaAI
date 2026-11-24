
function BarraProgresso({ concluidos, total }) {
  const percentual = total > 0 ? Math.round((concluidos / total) * 100) : 0

  return (
    <section className="treina-card progresso-sessao">
      <div className="treina-row treina-row--between">
        <h2 className="treina-card-title">Progresso da sessão</h2>
        <strong>{percentual}%</strong>
      </div>
      <progress className="treina-progress" value={concluidos} max={total || 1} aria-label="Exercícios concluídos" />
      <p className="treina-muted">{concluidos} de {total} exercícios concluídos</p>
    </section>
  )
}

export default BarraProgresso
