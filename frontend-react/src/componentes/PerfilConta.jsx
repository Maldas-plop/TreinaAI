
import { useEffect, useState } from 'react'
import { perfilParaTela } from '../../../shared/api/formatos.js'
import Perfil from './Perfil.jsx'

function PerfilConta({ api }) {
  const [resultado, setResultado] = useState(null)
  const [erro, setErro] = useState('')
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let ativo = true
    api.perfil().then((resposta) => {
      if (ativo) {
        setResultado(resposta)
        setErro('')
      }
    }).catch((falha) => {
      if (ativo) setErro(falha.message)
    })
    return () => { ativo = false }
  }, [api, recarga])

  function recarregar() {
    setResultado(null)
    setErro('')
    setRecarga(recarga + 1)
  }

  if (resultado) {
    return <Perfil api={api} inicial={perfilParaTela(resultado.dados)} etagInicial={resultado.etag} onRecarregar={recarregar} />
  }

  return (
    <div className="treina-card">
      {erro ? (
        <>
          <p className="treina-error" role="alert">{erro}</p>
          <button type="button" className="treina-button" onClick={recarregar}>Tentar novamente</button>
        </>
      ) : <p role="status">Carregando seu perfil…</p>}
    </div>
  )
}

export default PerfilConta
