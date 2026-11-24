
import Perfil from './componentes/Perfil.jsx'
import PerfilConta from './componentes/PerfilConta.jsx'
import TreinosConta from './componentes/TreinosConta.jsx'
import TreinosPage from './componentes/TreinosPage.jsx'
import './App.css'

function App({ pagina, api }) {
  if (pagina === 'perfil') {
    return <div className="treina-react">{api ? <PerfilConta api={api} /> : <Perfil />}</div>
  }

  return <div className="treina-react">{api ? <TreinosConta api={api} /> : <TreinosPage />}</div>
}

export default App
