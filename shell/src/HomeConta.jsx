
import { ArrowRight, CalendarDays, ChartNoAxesCombined, Dumbbell, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fusoAtual, semanaParaTela } from '../../shared/api/formatos.js'
import { formatarDataCurta } from '../../shared/training/metrics.js'
import { linkPagina } from './navigation.js'

const atalhos = [
  { id: 'treinos', titulo: 'Treinos', Icone: Dumbbell },
  { id: 'progresso', titulo: 'Progresso', Icone: TrendingUp },
  { id: 'relatorios', titulo: 'Relatórios', Icone: ChartNoAxesCombined },
]

function HomeConta({ api, revisao }) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [abrindo, setAbrindo] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const identificador = useRef(null)

  useEffect(() => {
    let ativo = true
    Promise.all([api.perfil(), api.progresso(fusoAtual()), api.sessaoAtiva(), api.treinos()])
      .then(([perfil, progresso, sessao, treinos]) => {
        if (!ativo) return
        setDados({ perfil: perfil.dados, semana: semanaParaTela(progresso), sessao, treinos })
        setErro('')
      })
      .catch((falha) => {
        if (ativo) setErro(falha.message)
      })
    return () => { ativo = false }
  }, [api, revisao, recarga])

  const destaque = dados?.sessao ?? dados?.treinos[0]

  async function iniciar() {
    setAbrindo(true)
    setErro('')
    try {
      if (!dados.sessao) {
        identificador.current ??= crypto.randomUUID()
        await api.iniciar({ treinoId: Number(destaque.id), clienteSessaoId: identificador.current })
      }
      window.location.hash = linkPagina('treinos')
    } catch (falha) {
      setErro(falha.message)
    } finally {
      setAbrindo(false)
    }
  }

  return (
    <div className="treina-page home-page">
      <header className="treina-stack">
        <h1 className="treina-title">{dados?.perfil.nome ? 'Olá, ' + dados.perfil.nome + '!' : 'Boas-vindas ao TreinaAí'}</h1>
        <p className="treina-muted">Treinos e evolução da sua conta.</p>
      </header>
      {!dados && !erro && <p role="status">Carregando dashboard…</p>}
      {erro && (
        <div className="treina-card">
          <p className="treina-error" role="alert">{erro}</p>
          <button className="treina-button treina-button--secondary" type="button" onClick={() => setRecarga(recarga + 1)}>
            Atualizar dados da conta
          </button>
        </div>
      )}
      {destaque && (
        <section className="treina-card treina-card--destaque">
          <span className="treina-kicker">{dados.sessao ? 'Sessão em andamento' : 'Treino em destaque'}</span>
          <h2 className="treina-card-title">{destaque.nome}</h2>
          {destaque.descricao && <p className="treina-muted">{destaque.descricao}</p>}
          <button className="treina-button" type="button" disabled={abrindo} onClick={iniciar}>
            {abrindo ? 'Aguarde…' : dados.sessao ? 'Retomar treino' : 'Iniciar treino'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      )}
      {dados && (
        <section className="treina-card">
          <h2 className="treina-card-title treina-row">
            <CalendarDays size={20} aria-hidden="true" /> Sua semana
          </h2>
          <p className="treina-muted">{formatarDataCurta(dados.semana.inicio)} a {formatarDataCurta(dados.semana.fim)}</p>
          <p><strong>{dados.semana.sessoes}</strong> de {dados.semana.meta} treinos planejados · {dados.semana.percentual}%</p>
          <progress className="treina-progress" aria-label="Progresso da meta semanal"
            max={dados.semana.meta} value={Math.min(dados.semana.sessoes, dados.semana.meta)} />
          {dados.semana.sessoes === 0 && <p className="treina-empty">Nenhum treino concluído nesta semana.</p>}
        </section>
      )}
      <div className="treina-grid">
        {atalhos.map(({ id, titulo, Icone }) => (
          <a key={id} className="treina-card home-atalho" href={linkPagina(id)}>
            <Icone size={22} aria-hidden="true" />
            <strong>{titulo}</strong>
          </a>
        ))}
      </div>
    </div>
  )
}

export default HomeConta
