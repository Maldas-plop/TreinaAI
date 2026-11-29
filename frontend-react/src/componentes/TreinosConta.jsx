
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { sessaoParaTela } from '../../../shared/api/formatos.js'
import ListaTreinos from './ListaTreinos.jsx'
import SessaoEmCurso from './SessaoEmCurso.jsx'
import TreinoConcluido from './TreinoConcluido.jsx'

function TreinosConta({ api }) {
  const estado = useSyncExternalStore(api.observar, api.snapshot)
  const [dados, setDados] = useState(null)
  const [catalogo, setCatalogo] = useState(false)
  const [resumo, setResumo] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const [estadoIa, setEstadoIa] = useState(null)
  const [triagem, setTriagem] = useState(null)
  const [erroIa, setErroIa] = useState('')
  const [sucessoIa, setSucessoIa] = useState('')
  const [gerandoPlano, setGerandoPlano] = useState(false)
  const ocupado = useRef(false)
  const idInicio = useRef(null)

  useEffect(() => {
    let ativo = true

    async function carregar() {
      try {
        const [treinos, sessao, planos] = await Promise.all([
          api.treinos(),
          api.sessaoAtiva(),
          api.planosPersonalizados(),
        ])
        const treinoAtivo = sessao ? await api.treino(sessao.treinoId, sessao.versaoTreinoId) : null
        const ciclos = await Promise.all((planos.dados ?? []).map(async (plano) => {
          try {
            return [plano.id, await api.progressoCiclo(plano.id)]
          } catch {
            return [plano.id, null]
          }
        }))
        if (ativo) {
          setDados({ treinos, sessao, treinoAtivo, planos: planos.dados ?? [], ciclos: Object.fromEntries(ciclos) })
        }
      } catch (falha) {
        if (ativo) setErro(falha.message)
      }
    }

    void carregar()

    api.estadoIa()
      .then((resultado) => {
        if (ativo) setEstadoIa(resultado)
      })
      .catch((falha) => {
        if (ativo) setErroIa(falha.message)
      })

    api.triagemIa()
      .then((resultado) => {
        if (ativo) setTriagem(resultado)
      })
      .catch((falha) => {
        if (ativo) setErroIa(falha.message)
      })
    return () => { ativo = false }
  }, [api, estado.revisao, recarga])

  async function responderTriagem(respostas) {
    setErroIa('')
    setSucessoIa('')
    try {
      const resultado = await api.salvarTriagemIa(respostas)
      setTriagem(resultado)
      setSucessoIa(resultado.dados.mensagem)
    } catch (falha) {
      setErroIa(falha.message)
    }
  }

  async function gerarPlano(pedido) {
    setGerandoPlano(true)
    setErroIa('')
    setSucessoIa('')
    try {
      const resultado = await api.gerarPlano(pedido)
      setSucessoIa('Plano “' + resultado.dados.nome + '” salvo no seu catálogo de treinos.')
      setRecarga((valor) => valor + 1)
    } catch (falha) {
      setErroIa(falha.message)
    } finally {
      setGerandoPlano(false)
    }
  }

  async function executar(operacao) {
    if (ocupado.current) return
    ocupado.current = true
    setSalvando(true)
    setErro('')
    try {
      await operacao()
    } catch (falha) {
      setErro(falha.message)
      if (falha.status === 409) setRecarga((valor) => valor + 1)
    } finally {
      ocupado.current = false
      setSalvando(false)
    }
  }

  function iniciar(treino) {
    return executar(async () => {
      if (dados.sessao?.treinoId !== treino.id) {
        if (idInicio.current?.treinoId !== treino.id) {
          idInicio.current = { treinoId: treino.id, id: crypto.randomUUID() }
        }
        const sessao = await api.iniciar({ treinoId: Number(treino.id), clienteSessaoId: idInicio.current.id })
        const treinoAtivo = await api.treino(sessao.treinoId, sessao.versaoTreinoId)
        setDados({ ...dados, sessao, treinoAtivo })
      }
      setCatalogo(false)
    })
  }

  function referencia() {
    return { sessaoId: dados.sessao.id, revisao: dados.sessao.revisao }
  }

  function alternar(posicao) {
    return executar(async () => {
      const concluidos = new Set(dados.sessao.posicoesConcluidas)
      if (concluidos.has(posicao)) concluidos.delete(posicao)
      else concluidos.add(posicao)

      const sessao = await api.atualizar({ ...referencia(), posicoes: [...concluidos] })
      setDados({ ...dados, sessao })
    })
  }

  function registrarDesempenho(posicao, series) {
    return executar(() => api.registrarDesempenho(dados.sessao.id, { posicao, series }))
  }

  function finalizar(avaliacao) {
    return executar(async () => {
      await api.avaliarSessao(dados.sessao.id, avaliacao)
      const sessao = await api.concluir(referencia())
      idInicio.current = null
      setResumo(sessaoParaTela(sessao))
      setDados({ ...dados, sessao: null, treinoAtivo: null })
    })
  }

  function descartar() {
    if (!window.confirm('Descartar a sessão da conta?')) return
    return executar(async () => {
      await api.descartar(referencia())
      idInicio.current = null
      setDados({ ...dados, sessao: null, treinoAtivo: null })
    })
  }

  if (resumo) {
    return <TreinoConcluido registro={resumo} erro={erro} onVoltar={() => setResumo(null)} />
  }

  if (!dados) {
    return (
      <div className="treina-card">
        {erro ? <p className="treina-error" role="alert">{erro}</p> : <p role="status">Carregando treinos…</p>}
        {erro && <button className="treina-button" type="button" onClick={() => {
          setErro('')
          setRecarga(recarga + 1)
        }}>Tentar novamente</button>}
      </div>
    )
  }

  if (!dados.sessao || !dados.treinoAtivo || catalogo) {
    return (
      <ListaTreinos treinos={dados.treinos} treinoAtivo={dados.treinoAtivo}
        planos={dados.planos} ciclos={dados.ciclos}
        erro={erro} onIniciar={iniciar} onDescartar={descartar} ocupado={salvando}
        estadoIa={estadoIa} triagem={triagem} gerandoPlano={gerandoPlano}
        erroIa={erroIa} sucessoIa={sucessoIa}
        onResponderTriagem={responderTriagem} onGerarPlano={gerarPlano} />
    )
  }

  return (
    <SessaoEmCurso
      treino={dados.treinoAtivo}
      lista={dados.treinoAtivo.exercicios}
      sessao={dados.sessao}
      concluidos={new Set(dados.sessao.posicoesConcluidas)}
      salvando={salvando}
      erro={erro}
      onVoltar={() => setCatalogo(true)}
      onAlternar={alternar}
      onRegistrarDesempenho={registrarDesempenho}
      onFinalizar={finalizar}
    />
  )
}

export default TreinosConta
