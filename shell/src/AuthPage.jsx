
import { useState } from 'react'
import { linkPagina } from './navigation.js'

function AuthPage({ api, cadastro }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    if (carregando) return
    if (cadastro && senha !== confirmacao) {
      setErro('As senhas precisam ser iguais.')
      return
    }

    setCarregando(true)
    setErro('')
    try {
      if (cadastro) await api.cadastrar(email, senha)
      else await api.entrar(email, senha)
      window.location.hash = linkPagina('inicio')
    } catch (falha) {
      setErro(falha.message)
    } finally {
      setCarregando(false)
    }
  }

  return (
    <section className="treina-page auth-page">
      <header className="treina-stack">
        <h1 className="treina-title">{cadastro ? 'Criar conta' : 'Entrar no TreinaAí'}</h1>
        <p className="treina-muted">Acesse seus treinos e sua evolução em outros dispositivos.</p>
      </header>
      <form className="treina-card treina-stack" onSubmit={enviar}>
        <label className="treina-field">
          E-mail
          <input name="email" type="email" autoComplete="email" required maxLength={254} value={email}
            onChange={(evento) => setEmail(evento.target.value)} />
        </label>
        <label className="treina-field">
          Senha
          <input name="senha" type="password" autoComplete={cadastro ? 'new-password' : 'current-password'}
            required minLength={12} maxLength={128} value={senha}
            onChange={(evento) => setSenha(evento.target.value)} />
        </label>
        {cadastro && (
          <label className="treina-field">
            Confirme a senha
            <input name="confirmacao" type="password" autoComplete="new-password" required value={confirmacao}
              onChange={(evento) => setConfirmacao(evento.target.value)} />
          </label>
        )}
        {erro && <p role="alert" className="treina-error">{erro}</p>}
        <button className="treina-button" type="submit" disabled={carregando}>
          {carregando ? 'Aguarde…' : cadastro ? 'Criar conta' : 'Entrar'}
        </button>
        <a className="auth-link" href={linkPagina(cadastro ? 'login' : 'cadastro')}>
          {cadastro ? 'Já tenho uma conta' : 'Criar uma conta'}
        </a>
        <a className="auth-link" href={linkPagina('inicio')}>Voltar ao início</a>
      </form>
    </section>
  )
}

export default AuthPage
