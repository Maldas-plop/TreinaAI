
import { useRef, useState } from 'react'
import {
  atualizarSessao,
  iniciarSessao,
  lerSessao,
  registrarConclusao,
  removerSessao,
} from '../../../shared/training/storage.js'
import { treinos, exercicios } from '../data/treinos.js'
import SessaoEmCurso from './SessaoEmCurso.jsx'
import ListaTreinos from './ListaTreinos.jsx'
import TreinoConcluido from './TreinoConcluido.jsx'

function TreinosPage() {
  const [sessao, setSessao] = useState(lerSessao)
  const [mostraCatalogo, setMostraCatalogo] = useState(false)
  const [resumo, setResumo] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const finalizando = useRef(false)

  const treino = treinos.find(({ id }) => id === sessao?.treinoId)
  const lista = treino ? exercicios[treino.id] : []
  const concluidos = new Set(
    sessao?.exerciciosConcluidos.filter((indice) => indice >= 0 && indice < lista.length),
  )

  function iniciar(treinoEscolhido) {
    try {
      setSessao(iniciarSessao(treinoEscolhido.id))
      setMostraCatalogo(false)
      setErro('')
    } catch {
      setErro('Não foi possível iniciar a sessão. Verifique o armazenamento do navegador.')
    }
  }

  function descartar() {
    if (!window.confirm('Descartar a sessão em andamento?')) return

    try {
      removerSessao(sessao.id)
      setSessao(null)
      setErro('')
    } catch {
      setErro('Não foi possível descartar a sessão.')
    }
  }

  function alternarExercicio(indice) {
    if (finalizando.current) return

    const proximos = new Set(concluidos)
    if (proximos.has(indice)) proximos.delete(indice)
    else proximos.add(indice)

    const atualizada = { ...sessao, exerciciosConcluidos: [...proximos] }
    try {
      setSessao(atualizarSessao(atualizada) ? atualizada : lerSessao())
      setErro('')
    } catch {
      setErro('Não foi possível guardar a mudança na sessão.')
    }
  }

  async function finalizar() {
    if (finalizando.current || lista.length === 0 || concluidos.size !== lista.length) return

    finalizando.current = true
    setSalvando(true)
    setErro('')

    const fim = new Date()
    const registro = {
      id: sessao.id,
      treinoId: treino.id,
      nome: treino.nome,
      inicio: sessao.inicio,
      data: fim.toISOString(),
      duracaoMinutos: Math.max(0, fim.getTime() - Date.parse(sessao.inicio)) / 60_000,
      exerciciosConcluidos: concluidos.size,
      totalExercicios: lista.length,
    }

    try {
      const salvo = await registrarConclusao(registro)
      setResumo(salvo)
      setSessao(null)
      removerSessao(sessao.id)
    } catch {
      setErro('Não foi possível guardar a sessão. Confira o armazenamento e tente novamente.')
    } finally {
      finalizando.current = false
      setSalvando(false)
    }
  }

  if (resumo) {
    return (
      <TreinoConcluido
        registro={resumo}
        erro={erro}
        onVoltar={() => setResumo(null)}
      />
    )
  }

  if (!treino || mostraCatalogo) {
    return (
      <ListaTreinos
        treinos={treinos}
        treinoAtivo={treino}
        erro={erro}
        onIniciar={iniciar}
        onDescartar={descartar}
      />
    )
  }

  return (
    <SessaoEmCurso
      treino={treino}
      lista={lista}
      sessao={sessao}
      concluidos={concluidos}
      salvando={salvando}
      erro={erro}
      onVoltar={() => setMostraCatalogo(true)}
      onAlternar={alternarExercicio}
      onFinalizar={finalizar}
    />
  )
}

export default TreinosPage
