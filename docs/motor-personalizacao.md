# Motor de personalização e ciclos

## Escopo implementado

O backend mantém o Gemini como gerador configurável, Europe PMC como fonte bibliográfica e PostgreSQL como fonte persistente. A geração continua condicionada à triagem liberada, perfil adulto completo, consentimento explícito, limite de frequência e disponibilidade de referências científicas. As decisões determinísticas de segurança são aplicadas antes e depois da chamada ao modelo.

O catálogo contém 103 códigos distintos no módulo `ia`. Cada item registra nome em português, grupos musculares, padrão de movimento, equipamento, locais, níveis, modalidade, tipo de execução, instruções e precauções. O contexto enviado ao Gemini contém no máximo 100 exercícios filtrados conforme local, experiência e equipamentos do Perfil; no modo `ambos`, as sessões podem usar casa ou academia. `ar_livre` é uma opção própria do Perfil.

## Planejamento e validação

O pedido pode selecionar ciclos de 4, 8 ou 12 semanas. O modelo retorna as fases do ciclo e um microciclo semanal, sem gerar antecipadamente cada sessão futura. São aceitas periodizações linear, ondulatória e autorregulada. A validação centralizada verifica schema, duração real calculada, faixa de exercícios, unicidade, equipamento, local, nível e recuperação entre grupos musculares em dias consecutivos.

As faixas de referência são 2–3 exercícios para 15 minutos, 3–5 para 30, 5–6 para 45, 5–8 para 60 e 6–9 para 90. Uma sessão abaixo do mínimo precisa de justificativa. Aquecimento, execução, descanso e transições entram no cálculo de duração; o backend rejeita estimativas incompatíveis com o Perfil.

## Registro e evolução

As sessões autenticadas aceitam desempenho por posição e número de série: repetições ou duração realizada, carga, RPE ou RIR, dificuldade, conclusão e sinal de dor. A avaliação da sessão registra percepção geral, recuperação e dor. Texto livre de desconforto é cifrado pelo mecanismo de perfil existente. Dados anteriores não são preenchidos com estimativas.

O relatório de ciclo apresenta sessões e exercícios concluídos, volume carga × repetições quando registrado, duração das séries, esforço, dificuldade, recuperação, dor, comparações observadas entre as metades do período e recomendações determinísticas. Dor bloqueia sugestão de progressão; recuperação baixa sugere redução; esforço elevado sugere manutenção. A progressão requer dados de pelo menos duas sessões consistentes e é uma sugestão, não alteração automática do plano.

O resumo enviado ao Gemini contém agregados das últimas 12 semanas e até 12 movimentos com desempenho registrado. Identificadores, nome, e-mail, peso, limitações e texto de desconforto não são incluídos.

## Persistência incremental

As migrações `1760000003000-ciclos-desempenho` e `1760000004000-duracao-desempenho` adicionam local de treino, dados do ciclo, metadados de exercício, medições por série e duração realizada. Os registros antigos sem duração continuam com `NULL`, diferente de duração igual a zero. Planos antigos permanecem consultáveis e não recebem ciclos ou medidas retroativas.

As migrações são aditivas. A operação `down` dessas duas migrações interrompe com mensagem explícita para evitar remoção acidental de dados de ciclos e desempenho; reversão requer uma migração de arquivamento aprovada.

Não há backfill ou aplicação de migrações no banco PostgreSQL persistente como parte desta alteração. A validação de migrações é executada em cluster PostgreSQL temporário e isolado pelo script `backend/test/executar-db.cjs`.

## Contratos adicionados

### REST autenticado

- `POST /api/v1/ia/treinos`: aceita `consentimentoDadosNaoIdentificaveis` e duração opcional `duracaoSemanas` (`4`, `8` ou `12`).
- `GET /api/v1/ia/treinos/:id/progresso`: semana, fase, sessões realizadas e adesão observada.
- `GET /api/v1/ia/treinos/:id/relatorio`: totais do ciclo e comparações com recomendações determinísticas.
- `POST /api/v1/sessoes/me/:sessaoId/desempenho`: registra séries do exercício identificado por `posicao`.
- `POST /api/v1/sessoes/me/:sessaoId/avaliacao`: registra percepção e recuperação da sessão.

Todas as rotas usam autenticação da conta e escopo por `usuario_id`. O identificador da sessão é extraído da rota. Os DTOs aparecem no Swagger em `/docs`.

### Interface

Treinos autenticados separam planos semanais personalizados do catálogo tradicional. Cada ciclo apresenta fase/semana atual, sessões, local, grupos, tempo e fontes efetivamente recuperadas. Durante a execução, o usuário pode abrir o registro por série; a avaliação da sessão é oferecida antes da conclusão. Progresso e Relatórios carregam dados de ciclos pela API e mantêm a visão histórica local quando executados sem conta.

## Limitações conhecidas

- Nenhuma chamada real ao Gemini é executada por testes; a integração é validada com fixture e exige chave configurada para uso real.
- Não há revisão profissional humana, ajuste automático do plano, controle de carga ou validação clínica individual.
- O MVP armazena o microciclo modelo e as fases; sessões futuras não são materializadas semana por semana.
- Indicadores de evolução refletem somente campos que a pessoa registrou. Métricas com carga ou duração ausentes não são inventadas.
- Progressão é uma orientação determinística apresentada no relatório; não modifica exercícios ou doses automaticamente.
- O benchmark de API é exploratório em loopback com banco efêmero e não representa desempenho de produção.

## Validação executada

- `backend`: `npm test` — build concluído; 12 testes unitários aprovados e nenhuma falha.
- `backend`: `npm run test:browser` — quatro migrações aplicadas no cluster PostgreSQL temporário; migrações e seeds repetidos; testes integrados REST/PostgreSQL/GraphQL/Socket.IO e IA com fixture, 2 aprovados e nenhuma falha; roteiro Chrome headless aprovado.
- O roteiro Chrome cobriu modo local, importação consentida, Perfil, sessão recuperada em contexto independente e após recarga, cinco páginas, larguras móvel/tablet/desktop, falha de API e entradas independentes dos microfrontends.
- Builds de backend, Shell, React e Vue concluídos. Lint de Shell e React concluído sem erros; Vue e backend não têm script lint configurado.
- O teste integrado registrou desempenho por série, verificou rejeição de acesso de outra conta, avaliação da sessão e totais de ciclo sem multiplicação por série.

O benchmark exploratório da validação integrada foi executado em loopback, com PostgreSQL efêmero, três aquecimentos e 20 chamadas sequenciais por operação: REST status mediana 6,77 ms / p95 9,88 ms; catálogo GraphQL autenticado 12,46 ms / 19,05 ms; progresso semanal autenticado 11,82 ms / 18,33 ms. São medidas locais de uma execução, não uma previsão de produção.

Nenhum teste chama o Gemini real. O roteiro visual não gera um ciclo com provedor real; a persistência, autorização e relatório de ciclo foram validados por integração usando fixture identificada como teste. Não houve alteração ou migração do banco persistente.
