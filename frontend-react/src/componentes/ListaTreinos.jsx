
import TreinoCard from './TreinoCard.jsx'
import GerarPlanoCard from './GerarPlanoCard.jsx'

function ListaTreinos({
  treinos, treinoAtivo, erro, onIniciar, onDescartar, ocupado,
  estadoIa, triagem, gerandoPlano, erroIa, sucessoIa, onResponderTriagem, onGerarPlano,
}) {
  return (
    <div className="treina-page treino-catalogo">
      <header className="treina-stack">
        <span className="treina-kicker">Catálogo</span>
        <h1 className="treina-title">Seus treinos</h1>
        <p className="treina-muted">Escolha a próxima sessão ou retome de onde parou.</p>
      </header>

      {treinoAtivo && (
        <div className="treina-card treina-card--destaque">
          <h2 className="treina-card-title">Sessão em andamento</h2>
          <p>{treinoAtivo.nome}</p>
          <div className="treina-row">
            <button className="treina-button" type="button" disabled={ocupado} onClick={() => onIniciar(treinoAtivo)}>
              Retomar sessão
            </button>
            <button className="treina-button treina-button--secondary" type="button" disabled={ocupado} onClick={onDescartar}>
              Descartar sessão
            </button>
          </div>
        </div>
      )}

      {erro && <p className="treina-error" role="alert">{erro}</p>}
      <GerarPlanoCard
        estadoIa={estadoIa}
        triagem={triagem}
        gerando={gerandoPlano}
        erro={erroIa}
        sucesso={sucessoIa}
        onResponderTriagem={onResponderTriagem}
        onGerarPlano={onGerarPlano}
      />
      <div className="treina-grid">
        {treinos.map((treino) => (
          <TreinoCard
            key={treino.id}
            treino={treino}
            ativo={treino.id === treinoAtivo?.id}
            desabilitado={ocupado || Boolean(treinoAtivo && treino.id !== treinoAtivo.id)}
            onIniciar={() => onIniciar(treino)}
          />
        ))}
      </div>
    </div>
  )
}

export default ListaTreinos
