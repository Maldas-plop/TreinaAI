
import { ArrowLeft, Check, Clock } from 'lucide-react'
import { useState } from 'react'
import { formatarDataCompleta } from '../../../shared/training/metrics.js'
import BarraProgresso from './BarraProgresso.jsx'
import ExercicioCard from './ExercicioCard.jsx'

function SessaoEmCurso({
  treino, lista, sessao, concluidos, salvando, erro,
  onVoltar, onAlternar, onRegistrarDesempenho, onFinalizar,
}) {
  const [avaliacao, setAvaliacao] = useState({ avaliacao: '', recuperacao: '', dor: false, desconforto: '' })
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
              onSalvarDesempenho={(series) => onRegistrarDesempenho(posicao, series)}
            />
          )
        })}
      </section>

      {erro && <p className="treina-error" role="alert">{erro}</p>}
      <div className="treina-stack">
        {concluidos.size < lista.length && (
          <p className="treina-muted">Conclua todos os exercícios para finalizar.</p>
        )}
        <section className="treina-card treino-avaliacao" aria-labelledby="avaliacao-sessao-titulo">
          <h2 id="avaliacao-sessao-titulo" className="treina-card-title">Como foi esta sessão?</h2>
          <div className="treina-row">
            <label className="treina-field">
              <span>Avaliação geral (opcional)</span>
              <select className="treina-input" value={avaliacao.avaliacao}
                onChange={(evento) => setAvaliacao({ ...avaliacao, avaliacao: evento.target.value })}>
                <option value="">Não informar</option>
                {[1, 2, 3, 4, 5].map((valor) => <option key={valor} value={valor}>{valor} de 5</option>)}
              </select>
            </label>
            <label className="treina-field">
              <span>Recuperação percebida (opcional)</span>
              <select className="treina-input" value={avaliacao.recuperacao}
                onChange={(evento) => setAvaliacao({ ...avaliacao, recuperacao: evento.target.value })}>
                <option value="">Não informar</option>
                {[1, 2, 3, 4, 5].map((valor) => <option key={valor} value={valor}>{valor} de 5</option>)}
              </select>
            </label>
          </div>
          <label className="treina-choice">
            <input type="checkbox" checked={avaliacao.dor}
              onChange={(evento) => setAvaliacao({ ...avaliacao, dor: evento.target.checked })} />
            <span>Relatar dor ou desconforto durante a sessão</span>
          </label>
          {avaliacao.dor && (
            <label className="treina-field">
              <span>Descrição opcional (armazenada cifrada)</span>
              <textarea className="treina-input" maxLength={800} rows={3}
                value={avaliacao.desconforto}
                onChange={(evento) => setAvaliacao({ ...avaliacao, desconforto: evento.target.value })} />
            </label>
          )}
        </section>
        <button
          className="treina-button"
          data-testid="treino-finalizar"
          type="button"
          disabled={salvando || concluidos.size < lista.length}
          onClick={() => onFinalizar({
            avaliacao: avaliacao.avaliacao ? Number(avaliacao.avaliacao) : undefined,
            recuperacao: avaliacao.recuperacao ? Number(avaliacao.recuperacao) : undefined,
            dor: avaliacao.dor,
            desconforto: avaliacao.desconforto || undefined,
          })}
        >
          <Check size={18} aria-hidden="true" /> {salvando ? 'Salvando sessão…' : 'Finalizar treino'}
        </button>
      </div>
    </div>
  )
}

export default SessaoEmCurso
