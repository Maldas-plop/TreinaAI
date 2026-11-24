
import { useState } from 'react'
import { perfilParaApi } from '../../shared/api/formatos.js'
import { lerHistorico, lerPerfil, lerSessao } from '../../shared/training/storage.js'
import { treinos } from '../../shared/training/catalogo.js'

function dataIso(valor) {
  return typeof valor === 'string' && Number.isFinite(Date.parse(valor))
    ? new Date(valor).toISOString()
    : null
}

function adaptarHistorico(item) {
  if (!item || !dataIso(item.data) || typeof item.nome !== 'string' || item.nome.length > 150
    || !item.nome.trim() || !Number.isInteger(item.exerciciosConcluidos)
    || !Number.isInteger(item.totalExercicios) || item.exerciciosConcluidos < 0
    || item.totalExercicios > 1000 || item.exerciciosConcluidos > item.totalExercicios) return null

  const id = typeof item.id === 'number' ? 'n:' + item.id : item.id
  if (typeof id !== 'string' || !/^(?:n:[0-9]{1,16}|[a-zA-Z0-9_-]{16,80})$/.test(id)) return null

  return {
    id,
    treinoId: Number.isInteger(item.treinoId) && item.treinoId > 0 ? item.treinoId : null,
    nome: item.nome,
    inicio: dataIso(item.inicio),
    termino: dataIso(item.data),
    duracaoMs: Number.isFinite(item.duracaoMinutos) && item.duracaoMinutos >= 0
      && Number.isSafeInteger(Math.round(item.duracaoMinutos * 60_000))
      ? Math.round(item.duracaoMinutos * 60_000)
      : null,
    concluidos: item.exerciciosConcluidos,
    total: item.totalExercicios,
  }
}

function lerDados() {
  const perfil = lerPerfil()
  const historico = lerHistorico()
  const ativa = lerSessao()
  const itens = historico.dados.map(adaptarHistorico).filter(Boolean)

  return {
    perfil: perfilParaApi(perfil.dados),
    historico: itens,
    invalidos: historico.dados.length - itens.length,
    leituraInvalida: historico.erro || perfil.erro,
    ativa: ativa && treinos.some((treino) => treino.id === ativa.treinoId) ? {
      id: ativa.id,
      treinoId: ativa.treinoId,
      inicio: ativa.inicio,
      posicoes: [...new Set(ativa.exerciciosConcluidos)],
    } : null,
  }
}

function ImportacaoLocal({ api, email }) {
  const [dados] = useState(lerDados)
  const [aberto, setAberto] = useState(false)
  const [selecoes, setSelecoes] = useState({ perfil: false, limitacoes: false, historico: false, ativa: false })
  const [previa, setPrevia] = useState(null)
  const [escolhidos, setEscolhidos] = useState([])
  const [plano, setPlano] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  function alternar(campo) {
    setSelecoes({ ...selecoes, [campo]: !selecoes[campo] })
  }

  async function preparar() {
    setErro('')
    setOcupado(true)
    const primeiro = { consentimento: true }
    if (selecoes.perfil) {
      primeiro.perfil = { ...dados.perfil }
      if (!selecoes.limitacoes) delete primeiro.perfil.limitacoes
    }
    if (selecoes.ativa && dados.ativa) primeiro.ativa = dados.ativa
    if (selecoes.historico) primeiro.historico = dados.historico.slice(0, 100)

    try {
      const resposta = await api.previaImportacao(primeiro)
      setPrevia(resposta.dados)
      const lotes = [{ ...primeiro, chave: crypto.randomUUID() }]
      if (selecoes.historico) {
        for (let i = 100; i < dados.historico.length; i += 100) {
          lotes.push({ consentimento: true, historico: dados.historico.slice(i, i + 100), chave: crypto.randomUUID() })
        }
      }
      setPlano(lotes)
    } catch (falha) {
      setErro(falha.message)
    } finally {
      setOcupado(false)
    }
  }

  async function confirmar() {
    setOcupado(true)
    setErro('')
    try {
      const recebidos = []
      for (const [indice, lote] of plano.entries()) {
        const { dados } = await api.importar(indice === 0
          ? { ...lote, substituir: escolhidos, versaoPerfil: previa.versaoPerfil }
          : lote)
        recebidos.push(dados.resultado)
      }
      setResultado(recebidos)
    } catch (falha) {
      setErro(falha.message + ' Os dados deste navegador continuam disponíveis.')
    } finally {
      setOcupado(false)
    }
  }

  const existePerfil = Object.keys(dados.perfil).length > 0
  if (!existePerfil && !dados.historico.length && !dados.ativa && !dados.invalidos && !dados.leituraInvalida) return null

  const itens = resultado?.flatMap((item) => item.historico) ?? []
  return (
    <section className="treina-card importacao-local">
      <h2 className="treina-card-title">Dados deste navegador</h2>
      {!aberto ? (
        <button type="button" className="treina-button treina-button--secondary" onClick={() => setAberto(true)}>
          Revisar importação
        </button>
      ) : (
        <div className="treina-stack">
          <p className="treina-muted">Conta de destino: {email}. Os dados locais continuarão disponíveis.</p>
          {(dados.invalidos > 0 || dados.leituraInvalida) && (
            <p className="treina-error">Parte dos dados locais não pôde ser lida e será mantida no navegador.</p>
          )}
          {!previa && (
            <>
              {existePerfil && <label><input type="checkbox" checked={selecoes.perfil} onChange={() => alternar('perfil')} /> Perfil</label>}
              {selecoes.perfil && dados.perfil.limitacoes && (
                <label><input type="checkbox" checked={selecoes.limitacoes} onChange={() => alternar('limitacoes')} /> Incluir limitações físicas</label>
              )}
              {dados.historico.length > 0 && (
                <label><input type="checkbox" checked={selecoes.historico} onChange={() => alternar('historico')} /> Histórico ({dados.historico.length})</label>
              )}
              {dados.ativa && <label><input type="checkbox" checked={selecoes.ativa} onChange={() => alternar('ativa')} /> Sessão em andamento</label>}
              <button className="treina-button" type="button" disabled={ocupado || (!selecoes.perfil && !selecoes.historico && !selecoes.ativa)} onClick={preparar}>
                Autorizar envio para revisão
              </button>
            </>
          )}
          {previa && !resultado && (
            <>
              {previa.existeSessaoAtiva && <p>A sessão ativa da conta será preservada.</p>}
              {previa.conflitosPerfil.length > 0 && <p>Marque os campos divergentes que deseja substituir:</p>}
              {previa.conflitosPerfil.map((campo) => (
                <label key={campo}>
                  <input type="checkbox" checked={escolhidos.includes(campo)} disabled={ocupado}
                    onChange={() => setEscolhidos(escolhidos.includes(campo)
                      ? escolhidos.filter((item) => item !== campo) : [...escolhidos, campo])} />
                  {' '}{rotulos[campo] ?? campo}
                </label>
              ))}
              <div className="treina-row">
                <button className="treina-button" type="button" disabled={ocupado} onClick={confirmar}>Confirmar importação</button>
                <button className="treina-button treina-button--secondary" type="button" disabled={ocupado} onClick={() => {
                  setPrevia(null)
                  setEscolhidos([])
                  setErro('')
                }}>Voltar à seleção</button>
              </div>
            </>
          )}
          {resultado && (
            <div role="status">
              Histórico: {itens.filter((item) => item.estado === 'importado').length} importados,
              {' '}{itens.filter((item) => item.estado === 'existente').length} já existentes e
              {' '}{itens.filter((item) => ['invalidado', 'conflito'].includes(item.estado)).length} pendentes.
              {resultado[0]?.perfil && (
                <p>Perfil: {resultado[0].perfil.aplicados.length} campos importados e {resultado[0].perfil.conflitos.length} conflitos preservados.</p>
              )}
              {resultado[0]?.ativa && <p>Sessão em andamento: {resultado[0].ativa.estado}.</p>}
            </div>
          )}
          {ocupado && <p role="status">Processando…</p>}
          {erro && <p className="treina-error" role="alert">{erro}</p>}
        </div>
      )}
    </section>
  )
}

const rotulos = {
  nome: 'Nome', idade: 'Idade', pesoKg: 'Peso', objetivo: 'Objetivo', nivel: 'Nível',
  localTreino: 'Local de treino', diasTreino: 'Disponibilidade semanal', tempoTreino: 'Tempo por treino',
  equipamentos: 'Equipamentos', limitacoes: 'Limitações físicas', fuso: 'Fuso horário',
}

export default ImportacaoLocal
