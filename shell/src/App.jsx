
import { useEffect, useState, useSyncExternalStore } from 'react'
import AuthPage from './AuthPage.jsx'
import HomePage from './HomePage.jsx'
import HomeConta from './HomeConta.jsx'
import ImportacaoLocal from './ImportacaoLocal.jsx'
import { apiTreinaAi as api } from './cliente.js'
import { linkPagina, paginaAtual, observarPagina } from './navigation.js'
import { ReactPage, VuePages } from './RemotePages.jsx'
import ShellNavigation from './ShellNavigation.jsx'
import './App.css'

function App() {
  const pagina = useSyncExternalStore(observarPagina, paginaAtual)
  const estado = useSyncExternalStore(api.observar, api.snapshot)
  const [erro, setErro] = useState('')
  const [saindo, setSaindo] = useState(false)
  const autenticado = estado.modo === 'conta'
  const pronto = autenticado || estado.modo === 'local'
  const chave = estado.usuario?.id ?? 'local'
  const autenticar = pagina === 'login' || pagina === 'cadastro'
  const mostraReact = pagina === 'treinos' || pagina === 'perfil'

  useEffect(() => {
    void api.restaurar()
  }, [])

  useEffect(() => {
    if (!autenticado) return

    void api.verificarConectividade()
    const timer = window.setInterval(api.verificarConectividade, 20_000)
    return () => window.clearInterval(timer)
  }, [autenticado])

  async function sair() {
    setErro('')
    setSaindo(true)
    try {
      await api.sair()
      window.location.hash = linkPagina('inicio')
    } catch (falha) {
      setErro(falha.message)
    } finally {
      setSaindo(false)
    }
  }

  return (
    <div className="app-shell">
      <ShellNavigation pagina={pagina} estado={estado} onSair={sair} saindo={saindo} />

      <main className="main-content">
        {erro && <p className="treina-card treina-error" role="alert">{erro}</p>}
        {autenticado && pagina === 'inicio' && (
          <ImportacaoLocal key={'importacao:' + chave} api={api} email={estado.usuario.email} />
        )}
        {autenticar && <AuthPage key={pagina} api={api} cadastro={pagina === 'cadastro'} />}
        {!autenticar && estado.modo === 'restaurando' && (
          <p className="treina-card" role="status">Verificando sessão…</p>
        )}
        {!autenticar && estado.modo === 'indisponivel' && (
          <section className="treina-card">
            <p role="alert">Não foi possível restaurar sua conta. Nenhum dado local foi aberto.</p>
            <button className="treina-button" type="button" onClick={api.restaurar}>Tentar reconectar</button>
            <a className="auth-link" href={linkPagina('login')}>Entrar novamente</a>
            <button className="treina-button treina-button--secondary" type="button" onClick={api.modoLocal}>
              Abrir o modo local
            </button>
          </section>
        )}
        {!autenticar && pronto && (
          <>
            {pagina === 'inicio' && (autenticado
              ? <HomeConta key={'inicio:' + chave} api={api} revisao={estado.revisao} />
              : <HomePage />)}
            {mostraReact && (
              <ReactPage key={'react:' + chave} pagina={pagina} api={autenticado ? api : null} />
            )}
            <VuePages key={'vue:' + chave} pagina={pagina} api={autenticado ? api : null} />
          </>
        )}
      </main>
    </div>
  )
}

export default App
