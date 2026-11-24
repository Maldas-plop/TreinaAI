import { Activity, UserRound } from 'lucide-react'
import { linkPagina, paginas } from './navigation.js'
import './ShellNavigation.css'

function ShellHeader({ pagina, estado, onSair, saindo }) {
  const conta = estado.modo === 'conta'
  const status = {
    local: 'Modo local',
    restaurando: 'Verificando sessão',
    indisponivel: 'Conta indisponível',
    conta: !estado.rede ? 'API indisponível'
      : estado.tempoReal && estado.mensageria === 'conectada' ? 'Conectado' : 'API conectada',
  }[estado.modo]
  return (
    <header className="shell-header">
      <a className="shell-brand" href={linkPagina('inicio')} aria-label="TreinaAí, página inicial">
        <span className="shell-brand-mark"><Activity aria-hidden="true" /></span>
        <span>Treina<span className="shell-brand-accent">Aí</span></span>
      </a>

      <div className="shell-header-actions">
        <div className="shell-account">
          <span className="shell-local-status" data-offline={estado.modo === 'indisponivel' || (conta && !estado.rede)}>
            {status}
          </span>
          {conta ? (
            <>
              <span className="shell-account-email" title={estado.usuario.email}>{estado.usuario.email}</span>
              <button type="button" className="auth-link" onClick={onSair} disabled={saindo}>{saindo ? 'Saindo…' : 'Sair'}</button>
            </>
          ) : estado.modo !== 'restaurando' && <a className="auth-link" href={linkPagina('login')}>Entrar</a>}
        </div>
        <a
          className="shell-profile"
          href={linkPagina('perfil')}
          aria-label="Abrir perfil"
          data-active={pagina === 'perfil'}
        >
          <UserRound aria-hidden="true" />
        </a>
      </div>
    </header>
  )
}

function ShellNavigation({ pagina, estado, onSair, saindo }) {
  return (
    <div className="shell-chrome">
      <ShellHeader pagina={pagina} estado={estado} onSair={onSair} saindo={saindo} />

      <nav className="shell-nav" aria-label="Navegação principal">
        {paginas.map(({ id, nome, Icone }) => (
          <a
            key={id}
            className="shell-nav-link"
            href={linkPagina(id)}
            aria-current={pagina === id ? 'page' : undefined}
          >
            <Icone aria-hidden="true" />
            <span>{nome}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}

export default ShellNavigation
