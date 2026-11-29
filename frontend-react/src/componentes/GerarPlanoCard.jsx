import { useState } from 'react'
import { Brain, ShieldCheck, Sparkles } from 'lucide-react'

const perguntas = [
  ['dorNoPeito', 'Sente dor no peito durante atividade física ou em repouso?'],
  ['desmaios', 'Teve desmaio recentemente?'],
  ['tonturaImportante', 'Tem tontura importante durante atividades?'],
  ['lesaoAtual', 'Está com lesão que limita seus movimentos?'],
  ['condicaoDeSaude', 'Tem alguma condição de saúde que possa exigir orientação profissional?'],
  ['restricaoMedica', 'Recebeu alguma restrição médica para atividade física?'],
]

const respostasVazias = Object.fromEntries(perguntas.map(([campo]) => [campo, false]))

function GerarPlanoCard({
  estadoIa,
  triagem,
  gerando,
  erro,
  sucesso,
  onResponderTriagem,
  onGerarPlano,
}) {
  const [aberto, setAberto] = useState(false)
  const [respostas, setRespostas] = useState(respostasVazias)
  const [confirmouLeitura, setConfirmouLeitura] = useState(false)
  const [consentimento, setConsentimento] = useState(false)
  const [duracaoSemanas, setDuracaoSemanas] = useState(4)
  const estado = triagem?.dados
  const triagemLiberada = estado?.atualizada && estado?.liberada
  const triagemBloqueada = estado?.atualizada && estado?.respondida && !estado?.liberada
  const configurada = estadoIa?.dados?.configurado

  function alterarResposta(campo, valor) {
    setRespostas((atual) => ({ ...atual, [campo]: valor }))
  }

  async function enviar(evento) {
    evento.preventDefault()
    if (!triagemLiberada) {
      await onResponderTriagem({ confirmouLeitura, ...respostas })
      return
    }
    await onGerarPlano({
      consentimentoDadosNaoIdentificaveis: consentimento,
      duracaoSemanas,
    })
  }

  return (
    <section className="treina-card treino-ia-card" aria-labelledby="treino-ia-titulo">
      <div className="treina-row treino-ia-cabecalho">
        <Sparkles size={22} aria-hidden="true" />
        <span className="treina-kicker">Plano personalizado</span>
      </div>
      <h2 id="treino-ia-titulo" className="treina-card-title">Monte uma semana para sua rotina</h2>
      <p className="treina-muted">
        O plano usa seu Perfil e referências recuperadas no Europe PMC. A triagem é preventiva e não é uma avaliação clínica.
      </p>

      {!configurada && (
        <p className="treina-muted" role="status">
          A geração por Gemini está indisponível até configurar a chave no backend. Seus treinos existentes continuam disponíveis.
        </p>
      )}
      {sucesso && <p className="treina-success" role="status">{sucesso}</p>}
      {erro && <p className="treina-error" role="alert">{erro}</p>}

      {!aberto ? (
        <button
          className="treina-button"
          type="button"
          disabled={!configurada || gerando}
          onClick={() => setAberto(true)}
        >
          <Brain size={18} aria-hidden="true" />
          Gerar treino personalizado
        </button>
      ) : (
        <form className="treina-stack treino-ia-form" onSubmit={enviar}>
          {!triagemLiberada && !triagemBloqueada && (
            <fieldset className="treino-ia-perguntas">
              <legend>Triagem de prontidão para atividade física</legend>
              <p className="treina-muted">
                Marque “Sim” para qualquer situação que se aplique. Um sinal positivo bloqueia a geração automática.
              </p>
              {perguntas.map(([campo, texto]) => (
                <label className="treina-choice" key={campo}>
                  <input
                    type="checkbox"
                    checked={respostas[campo]}
                    onChange={(evento) => alterarResposta(campo, evento.target.checked)}
                  />
                  <span>{texto}</span>
                </label>
              ))}
              <label className="treina-choice">
                <input
                  type="checkbox"
                  checked={confirmouLeitura}
                  onChange={(evento) => setConfirmouLeitura(evento.target.checked)}
                  required
                />
                <span>Entendi que esta triagem não diagnostica e não substitui orientação profissional.</span>
              </label>
            </fieldset>
          )}

          {triagemBloqueada && (
            <div className="treino-ia-alerta" role="alert">
              <ShieldCheck size={20} aria-hidden="true" />
              <p>A triagem identificou um sinal que exige avaliação profissional. A geração automática está bloqueada.</p>
            </div>
          )}

          {triagemLiberada && (
            <label className="treina-field">
              <span>Duração do ciclo</span>
              <select
                className="treina-input"
                value={duracaoSemanas}
                onChange={(evento) => setDuracaoSemanas(Number(evento.target.value))}
              >
                <option value={4}>4 semanas</option>
                <option value={8}>8 semanas</option>
                <option value={12}>12 semanas</option>
              </select>
            </label>
          )}

          {triagemLiberada && (
            <label className="treina-choice">
              <input
                type="checkbox"
                checked={consentimento}
                onChange={(evento) => setConsentimento(evento.target.checked)}
                required
              />
              <span>
                Autorizo o envio de preferências sem nome, e-mail ou identificador ao Google Gemini. Informações médicas não são enviadas.
              </span>
            </label>
          )}

          {triagem?.dados?.respondida && !triagem?.dados?.atualizada && (
            <p className="treina-muted" role="status">
              Seu Perfil mudou. Responda novamente à triagem antes de gerar outro plano.
            </p>
          )}

          <div className="treina-row treino-ia-acoes">
            {!triagemBloqueada && (
              <button
                className="treina-button"
                type="submit"
                disabled={gerando || (triagemLiberada && !consentimento)}
              >
                {gerando ? 'Preparando plano…' : triagemLiberada ? 'Gerar com Gemini' : 'Registrar triagem'}
              </button>
            )}
            <button className="treina-button treina-button--secondary" type="button" onClick={() => setAberto(false)}>
              Fechar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

export default GerarPlanoCard
