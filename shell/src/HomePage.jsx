
import { ArrowRight, CalendarDays, ChartNoAxesCombined, Dumbbell, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { treinos } from '../../shared/training/catalogo.js'
import {
  formatarDataCurta,
  metaSemanal,
  percentualDaMeta,
  resumirSemana,
} from '../../shared/training/metrics.js'
import { iniciarSessao, lerHistorico, lerPerfil, lerSessao, observarDados } from '../../shared/training/storage.js'
import { linkPagina } from './navigation.js'

const atalhos = [
  { id: 'treinos', titulo: 'Treinos', descricao: 'Encontre sua próxima sessão.', Icone: Dumbbell },
  { id: 'progresso', titulo: 'Progresso', descricao: 'Acompanhe sua semana.', Icone: TrendingUp },
  { id: 'relatorios', titulo: 'Relatórios', descricao: 'Consulte seu histórico.', Icone: ChartNoAxesCombined },
]

function lerDashboard() {
  return {
    perfil: lerPerfil().dados,
    historico: lerHistorico(),
    sessao: lerSessao(),
    agora: new Date(),
  }
}

function HomePage() {
  const [dados, setDados] = useState(lerDashboard)
  const [erroSessao, setErroSessao] = useState('')
  const { perfil, historico, sessao, agora } = dados
  const nome = typeof perfil.nome === 'string' ? perfil.nome.trim() : ''
  const treinoEmAndamento = treinos.find(({ id }) => id === sessao?.treinoId)
  const destaque = treinoEmAndamento ?? treinos[0]
  const semana = resumirSemana(historico.dados, agora)
  const meta = metaSemanal(perfil)
  const percentual = percentualDaMeta(semana.sessoes, meta)

  useEffect(() => {
    function atualizar() {
      setDados(lerDashboard())
    }

    const parar = observarDados(atualizar)
    const relogio = window.setInterval(atualizar, 60_000)

    return () => {
      parar()
      window.clearInterval(relogio)
    }
  }, [])

  function abrirTreino() {
    try {
      iniciarSessao(destaque.id)
      window.location.hash = linkPagina('treinos')
    } catch {
      setErroSessao('Não foi possível iniciar o treino. Verifique o armazenamento do navegador.')
    }
  }

  return (
    <div className="treina-page home-page">
      <header className="treina-stack">
        <span className="treina-kicker">TreinaAí</span>
        <h1 className="treina-title">{nome ? 'Olá, ' + nome + '!' : 'Boas-vindas ao TreinaAí'}</h1>
        <p className="treina-muted">Seus treinos e sua evolução em um só lugar.</p>
      </header>

      <section className="treina-card treina-card--destaque">
        <span className="treina-kicker">{treinoEmAndamento ? 'Sessão em andamento' : 'Treino em destaque'}</span>
        <h2 className="treina-card-title">{destaque.nome}</h2>
        <p className="treina-muted">{destaque.descricao}</p>
        <button className="treina-button" type="button" onClick={abrirTreino}>
          {treinoEmAndamento ? 'Retomar treino' : 'Iniciar treino'}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {erroSessao && <p className="treina-error" role="alert">{erroSessao}</p>}
      </section>

      <section className="treina-stack">
        <div className="treina-row treina-row--between home-semana">
          <h2 className="treina-card-title treina-row">
            <CalendarDays size={20} aria-hidden="true" /> Sua semana
          </h2>
          <span className="treina-muted">
            {formatarDataCurta(semana.inicio)} a {formatarDataCurta(semana.fim)}
          </span>
        </div>
        {historico.erro ? (
          <p className="treina-card treina-error" role="alert">
            Não foi possível ler o histórico salvo neste navegador.
          </p>
        ) : (
          <div className="treina-grid" aria-live="polite">
            <article className="treina-card">
              <span className="treina-muted">Treinos concluídos</span>
              <strong className="treina-value">{semana.sessoes}</strong>
              {!semana.sessoes && <p className="treina-empty">Nenhum treino concluído nesta semana.</p>}
            </article>
            <article className="treina-card">
              <span className="treina-muted">Meta semanal</span>
              <strong className="treina-value">{percentual}%</strong>
              <progress
                className="treina-progress"
                value={Math.min(semana.sessoes, meta)}
                max={meta}
                aria-label="Progresso da meta semanal"
              />
              <p className="treina-muted">{semana.sessoes} de {meta} treinos planejados.</p>
            </article>
          </div>
        )}
      </section>

      <section className="treina-stack">
        <h2 className="treina-card-title">Sua jornada</h2>
        <div className="treina-grid">
          {atalhos.map(({ id, titulo, descricao, Icone }) => (
            <a key={id} className="treina-card home-atalho" href={linkPagina(id)}>
              <Icone size={22} aria-hidden="true" />
              <strong>{titulo}</strong>
              <span className="treina-muted">{descricao}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}

export default HomePage
