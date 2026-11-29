
import { Check, UserRound } from 'lucide-react'
import { useState } from 'react'
import { perfilParaApi } from '../../../shared/api/formatos.js'
import { lerPerfil, salvarPerfil } from '../../../shared/training/storage.js'

const nenhumEquipamento = 'Nenhum (peso corporal)'
const opcoesEquipamento = [
  nenhumEquipamento,
  'Halteres',
  'Elásticos',
  'Colchonete',
  'Barra fixa',
  'Cadeira firme',
  'Aparelhos de academia',
  'Barra olímpica',
  'Anilhas',
  'Banco de musculação',
  'Polias e cabos',
  'Equipamento cardiovascular',
]

const equipamentosDeAcademia = new Set([
  'Aparelhos de academia',
  'Barra olímpica',
  'Anilhas',
  'Banco de musculação',
  'Polias e cabos',
  'Equipamento cardiovascular',
])

function equipamentosPorLocal(local) {
  if (local === 'academia') return opcoesEquipamento
  if (local === 'ar_livre') {
    return opcoesEquipamento.filter((item) => (
      !equipamentosDeAcademia.has(item) || item === 'Barra fixa'
    ))
  }
  if (local === 'casa') {
    return opcoesEquipamento.filter((item) => !equipamentosDeAcademia.has(item))
  }
  return opcoesEquipamento
}

const secoes = [
  {
    id: 'dados',
    titulo: 'Dados pessoais',
    campos: [
      { id: 'nome', rotulo: 'Nome', type: 'text', autoComplete: 'name' },
      { id: 'idade', rotulo: 'Idade', type: 'number', min: 1, max: 120, step: 1 },
      { id: 'peso', rotulo: 'Peso (kg)', type: 'number', min: 1, max: 300, step: 'any' },
    ],
  },
  {
    id: 'preferencias',
    titulo: 'Preferências de treino',
    campos: [
      {
        id: 'objetivo', rotulo: 'Objetivo', opcoes: [
          ['emagrecimento', 'Emagrecimento'],
          ['hipertrofia', 'Ganho de massa muscular'],
          ['condicionamento', 'Condicionamento físico'],
          ['saude', 'Saúde e bem-estar'],
        ],
      },
      {
        id: 'nivel', rotulo: 'Nível de experiência', opcoes: [
          ['iniciante', 'Iniciante'],
          ['intermediario', 'Intermediário'],
          ['avancado', 'Avançado'],
        ],
      },
      {
        id: 'localTreino', rotulo: 'Local de treino', opcoes: [
          ['casa', 'Em casa'],
          ['academia', 'Na academia'],
          ['ar_livre', 'Ao ar livre'],
          ['ambos', 'Nos dois lugares'],
        ],
      },
      {
        id: 'diasTreino', rotulo: 'Disponibilidade semanal', opcoes: [
          ['1', '1 dia por semana'],
          ...['2', '3', '4', '5', '6', '7'].map((dias) => [dias, dias + ' dias por semana']),
        ],
      },
      {
        id: 'tempoTreino', rotulo: 'Tempo disponível por treino', opcoes: [
          ...['15', '30', '45', '60', '90'].map((minutos) => [minutos, minutos + ' minutos']),
        ],
      },
    ],
  },
]

const campos = secoes.flatMap((secao) => secao.campos)

function texto(valor) {
  return typeof valor === 'string' || typeof valor === 'number' ? String(valor) : ''
}

function carregarPerfil(dados) {
  return {
    ...Object.fromEntries(campos.map(({ id }) => [id, texto(dados[id])])),
    limitacoes: texto(dados.limitacoes),
    equipamentos: Array.isArray(dados.equipamentos)
      ? dados.equipamentos.filter((item) => typeof item === 'string')
      : [],
  }
}

function validarPerfil(perfil) {
  const erros = {}

  if (!perfil.nome.trim()) erros.nome = 'Informe seu nome.'

  const idade = Number(perfil.idade)
  if (!Number.isInteger(idade) || idade < 1 || idade > 120) {
    erros.idade = 'Informe uma idade inteira entre 1 e 120 anos.'
  }

  const peso = Number(perfil.peso)
  if (!Number.isFinite(peso) || peso < 1 || peso > 300) {
    erros.peso = 'Informe um peso entre 1 e 300 kg.'
  }

  for (const { id, opcoes } of campos) {
    if (opcoes && !opcoes.some(([valor]) => valor === perfil[id])) {
      erros[id] = 'Selecione uma opção válida.'
    }
  }

  return erros
}

function CampoPerfil({ campo, valor, erro, onAlterar }) {
  const { id, rotulo, opcoes, ...atributos } = campo
  const propriedades = {
    id: 'perfil-' + id,
    name: id,
    value: valor,
    required: true,
    onChange: (evento) => onAlterar(id, evento.target.value),
    'aria-invalid': Boolean(erro),
    'aria-describedby': erro ? 'erro-perfil-' + id : undefined,
  }

  return (
    <div className="treina-field">
      <label htmlFor={propriedades.id}>{rotulo}</label>
      {opcoes ? (
        <select {...propriedades}>
          <option value="">Selecione</option>
          {opcoes.map(([opcao, nome]) => <option key={opcao} value={opcao}>{nome}</option>)}
        </select>
      ) : (
        <input {...propriedades} {...atributos} />
      )}
      {erro && <span className="treina-error" id={'erro-perfil-' + id}>{erro}</span>}
    </div>
  )
}

function Perfil({ api, inicial, etagInicial, onRecarregar }) {
  const [leituraInicial] = useState(() => api ? { dados: inicial, erro: false } : lerPerfil())
  const [perfil, setPerfil] = useState(() => carregarPerfil(leituraInicial.dados))
  const [validacaoVisivel, setValidacaoVisivel] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [etag, setEtag] = useState(etagInicial)
  const [salvando, setSalvando] = useState(false)
  const erros = validarPerfil(perfil)
  const equipamentosDisponiveis = equipamentosPorLocal(perfil.localTreino)
  const erroInicial = leituraInicial.erro && !feedback

  function persistir(dados, mensagem) {
    try {
      salvarPerfil({ ...dados, nome: dados.nome.trim() })
      setFeedback({ mensagem, erro: false })
    } catch {
      setFeedback({
        mensagem: 'Não foi possível salvar o perfil no navegador. Os dados anteriores foram preservados.',
        erro: true,
      })
    }
  }

  function alterar(campo, valor) {
    const atualizado = { ...perfil, [campo]: valor }
    setPerfil(atualizado)

    if (api) {
      setFeedback(null)
      return
    }

    if (Object.keys(validarPerfil(atualizado)).length === 0) {
      persistir(atualizado, 'Alterações salvas neste navegador.')
    } else {
      setFeedback({ mensagem: 'Corrija os campos obrigatórios para salvar as alterações.', erro: false })
    }
  }

  function alternarEquipamento(equipamento) {
    const equipamentos = perfil.equipamentos
    const selecionado = equipamentos.includes(equipamento)

    if (selecionado) {
      alterar('equipamentos', equipamentos.filter((item) => item !== equipamento))
    } else if (equipamento === nenhumEquipamento) {
      alterar('equipamentos', [nenhumEquipamento])
    } else {
      alterar('equipamentos', [
        ...equipamentos.filter((item) => item !== nenhumEquipamento),
        equipamento,
      ])
    }
  }

  async function enviar(evento) {
    evento.preventDefault()

    if (Object.keys(erros).length > 0) {
      const formulario = evento.currentTarget
      setValidacaoVisivel(true)
      setFeedback({ mensagem: 'Confira os campos destacados antes de salvar.', erro: true })
      window.requestAnimationFrame(() => formulario.querySelector('[aria-invalid="true"]')?.focus())
      return
    }

    if (!api) {
      persistir(perfil, 'Perfil salvo com sucesso.')
      return
    }

    if (salvando) return
    setSalvando(true)
    setFeedback(null)
    try {
      const resposta = await api.salvarPerfil(perfilParaApi(perfil), etag)
      setEtag(resposta.etag)
      setFeedback({ mensagem: 'Perfil salvo na sua conta.', erro: false })
    } catch (falha) {
      setFeedback({ mensagem: falha.message, erro: true, conflito: falha.status === 412 })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="treina-page perfil-container">
      <header className="treina-stack">
        <span className="treina-kicker treina-row"><UserRound size={20} aria-hidden="true" /> Sua conta</span>
        <h1 className="treina-title">Meu perfil</h1>
        <p className="treina-muted">{api ? 'Salve as alterações na sua conta.' : 'As alterações válidas são salvas automaticamente neste navegador.'}</p>
      </header>

      <form className="treina-stack perfil-form" onSubmit={enviar} noValidate>
        {secoes.map(({ id, titulo, campos }) => (
          <section key={id} className="treina-card" aria-labelledby={'perfil-secao-' + id}>
            <h2 className="treina-card-title" id={'perfil-secao-' + id}>{titulo}</h2>
            <div className="treina-grid">
              {campos.map((campo) => (
                <CampoPerfil
                  key={campo.id}
                  campo={campo}
                  valor={perfil[campo.id]}
                  erro={validacaoVisivel ? erros[campo.id] : undefined}
                  onAlterar={alterar}
                />
              ))}
            </div>
          </section>
        ))}

        <fieldset className="treina-card perfil-equipamentos">
          <legend>Equipamentos disponíveis</legend>
          <div className="treina-grid">
            {equipamentosDisponiveis.map((equipamento) => (
              <label className="treina-choice" key={equipamento}>
                <input
                  type="checkbox"
                  checked={perfil.equipamentos.includes(equipamento)}
                  onChange={() => alternarEquipamento(equipamento)}
                />
                {equipamento}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="treina-card treina-field">
          <label htmlFor="perfil-limitacoes">Dores, lesões ou limitações físicas (opcional)</label>
          <textarea
            id="perfil-limitacoes"
            name="limitacoes"
            rows={4}
            value={perfil.limitacoes}
            onChange={(evento) => alterar('limitacoes', evento.target.value)}
          />
        </div>

        <div className="treina-stack">
          {erroInicial && (
            <p className="treina-error" role="alert">Não foi possível ler o perfil salvo neste navegador.</p>
          )}
          {feedback && (
            <p className={feedback.erro ? 'treina-error' : 'treina-muted'} role={feedback.erro ? 'alert' : 'status'}>
              {feedback.mensagem}
            </p>
          )}
          {feedback?.conflito && (
            <button className="treina-button treina-button--secondary" type="button" onClick={onRecarregar}>
              Recarregar a versão da conta
            </button>
          )}
          <button className="treina-button" type="submit" disabled={salvando}>
            <Check size={18} aria-hidden="true" /> {salvando ? 'Salvando…' : 'Salvar perfil'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default Perfil
