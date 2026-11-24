import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'

const ReactMicrofrontend = lazy(() => import('frontend_react/App'))

function RemoteStatus({ erro = false }) {
  if (!erro) {
    return <p className="treina-card remote-status" role="status">Carregando página…</p>
  }

  return (
    <div className="treina-card remote-status" role="alert">
      <p>Não foi possível carregar esta página.</p>
      <button className="treina-button" type="button" onClick={() => window.location.reload()}>
        Recarregar página
      </button>
    </div>
  )
}

class RemoteErrorBoundary extends Component {
  state = { erro: false }

  static getDerivedStateFromError() {
    return { erro: true }
  }

  componentDidCatch(error) {
    console.error('Erro no microfrontend React:', error)
  }

  render() {
    return this.state.erro ? <RemoteStatus erro /> : this.props.children
  }
}

export function ReactPage({ pagina, api }) {
  return (
    <section className="remote-page">
      <RemoteErrorBoundary>
        <Suspense fallback={<RemoteStatus />}>
          <ReactMicrofrontend pagina={pagina} api={api} />
        </Suspense>
      </RemoteErrorBoundary>
    </section>
  )
}

export function VuePages({ pagina, api }) {
  const container = useRef(null)
  const montagem = useRef(null)
  const destino = useRef(pagina)
  const [estado, setEstado] = useState('carregando')
  const visivel = pagina === 'progresso' || pagina === 'relatorios'

  useEffect(() => {
    if (!visivel) return

    destino.current = pagina
    montagem.current?.atualizarPagina?.(pagina)
  }, [pagina, visivel])

  useEffect(() => {
    let ativo = true

    import('frontend_vue/mount')
      .then(({ mount }) => {
        if (ativo && container.current) {
          montagem.current = mount(container.current, destino.current, api)
          setEstado('pronto')
        }
      })
      .catch((error) => {
        if (ativo) {
          console.error('Erro no microfrontend Vue:', error)
          setEstado('erro')
        }
      })

    return () => {
      ativo = false
      montagem.current?.()
      montagem.current = null
    }
  }, [api])

  return (
    <section className="remote-page" hidden={!visivel}>
      {estado !== 'pronto' && <RemoteStatus erro={estado === 'erro'} />}
      <div ref={container} hidden={estado !== 'pronto'} />
    </section>
  )
}
