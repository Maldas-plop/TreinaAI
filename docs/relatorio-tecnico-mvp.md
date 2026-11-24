# Relatório técnico do MVP TreinaAí

Documento de evidências para elaboração do relatório acadêmico. Distingue o que está no código do que foi exercitado neste ambiente.

## 1. Introdução e objetivo

TreinaAí é um MVP de acompanhamento de atividade física com treino demonstrativo, perfil, histórico, métricas e geração personalizada condicionada a triagem preventiva. O produto busca ampliar o acesso a orientação geral de treinamento, sem diagnosticar, tratar ou substituir profissionais qualificados.

## 2. Escopo do MVP

Implementado no código: cinco páginas, modo local e autenticado, persistência local compatível, contas, Perfil, catálogo, sessões, histórico, progresso, relatórios, importação consentida, REST, GraphQL, Socket.IO, outbox RabbitMQ, triagem cifrada, adaptador Google Gemini e pesquisa Europe PMC.

Limites verificados nesta entrega: geração real exige chave Gemini no backend e acesso externo; consulta Europe PMC exige rede; banco persistente exige credenciais administrativas; RabbitMQ exige broker. Nenhum desses serviços foi representado como funcionalmente validado sem acesso.

## 3. Organização do repositório e versionamento

Árvore resumida baseada nos arquivos do workspace (artefatos gerados e `node_modules` omitidos):

```text
.
├── .github/workflows/ci.yml
├── backend/
│   ├── migrations/ (inicial, IA científica)
│   ├── migrations-vector/
│   ├── scripts/ (build, migrar, seed)
│   ├── seeds/
│   ├── src/config, database, graphql, http
│   ├── src/modules/{auth,catalogo,ia,importacao,mensageria,metricas,perfil,sessoes,tempo-real,usuarios}
│   ├── src/main.ts, app.module.ts, schema.graphql
│   └── test/ (unidade, API/DB, IA, RabbitMQ, Chrome)
├── docs/{postman,relatorio-tecnico-mvp.md}
├── frontend-react/src/{componentes,data}
├── frontend-vue/src/pages
├── infra/postgres/
├── shared/{api,design-system,training}
└── shell/src/
```

O repositório Git local foi inicializado durante a conclusão, sem publicação externa. Commits registrados são listados no relatório de execução, após os testes finais.

## 4. Stack tecnológica e justificativas

Shell e microfrontend A usam React e Vite; microfrontend B usa Vue 3 e Vite; Module Federation preserva composição e entradas independentes. O backend é NestJS 12/Express 5 em monólito modular: nesta implantação há um único processo e fronteiras de módulos, em vez de microsserviços com processos e operação independentes. PostgreSQL é a fonte persistente, Socket.IO fornece eventos em tempo real e RabbitMQ/outbox desacopla a publicação. Gemini é encapsulado por um serviço para não propagar a credencial aos clientes.

Ambiente observado: Windows, Node.js 26.13.0, npm 11.20.0 e PostgreSQL nativo 18. Bibliotecas relevantes: NestJS 12.4.2, Express 5.3.0, `@google/genai` 3.6.1, `@nestjs/swagger` 12.1.2, `pg` 8.23.1, React/Vite e Vue/Vite nas versões fixadas nos respectivos lockfiles.

## 5. Arquitetura do backend

```mermaid
flowchart LR
  Browser[Shell React] -->|REST auth/profile/import| Nest[NestJS modular monolith]
  Browser -->|GraphQL| Nest
  Browser <-->|Socket.IO autenticado| Nest
  Shell -->|Module Federation| React[React: Treinos e Perfil]
  Shell -->|Module Federation| Vue[Vue: Progresso e Relatórios]
  React --> Shared[shared/api]
  Vue --> Shared
  Shared --> Nest
  Nest --> PG[(PostgreSQL)]
  Nest -->|transactional outbox| Outbox[(PostgreSQL outbox)]
  Outbox --> Rabbit[RabbitMQ topic exchange]
  Nest -->|metadados e resumos| PMC[Europe PMC REST]
  Nest -->|JSON estruturado, sem identificadores| Gemini[Google Gemini API]
```

Módulos de domínio incluem autenticação, usuários, Perfil, catálogo, sessões, métricas, importação, tempo real, mensageria e IA. REST, GraphQL e gateway usam serviços de domínio existentes quando aplicável. RabbitMQ não substitui o estado PostgreSQL.

## 6. Design e documentação das APIs

REST OpenAPI/Swagger de desenvolvimento: `GET /docs`, documento JSON em `/docs/openapi.json`. REST versionado usa `/api/v1`. GraphQL e schema SDL ficam em `/graphql` e `backend/src/schema.graphql`. Eventos Socket.IO em `/realtime`:

| Evento | Conteúdo/uso |
| --- | --- |
| `sessao.atualizada` | Invalida/atualiza o estado da sessão do próprio usuário. |
| `sessao.concluida` | Atualiza histórico e indicadores do próprio usuário. |
| `perfil.atualizado` | Sinaliza revisão do Perfil da própria conta. |
| `importacao.concluida` | Sinaliza recibo de importação da própria conta. |

### Inventário REST

| Método e caminho | Acesso | Descrição |
| --- | --- | --- |
| `GET /api/status` | Público | Liveness da API. |
| `GET /api/ready` | Público | Prontidão do PostgreSQL e estado informativo da mensageria. |
| `POST /api/v1/auth/cadastro` | Público + Origin/CSRF | Cadastro com senha Argon2id. |
| `POST /api/v1/auth/login` | Público + Origin/CSRF | JWT no corpo e refresh em cookie HttpOnly. |
| `POST /api/v1/auth/renovar` | Cookie + Origin/CSRF | Rotação de refresh. |
| `POST /api/v1/auth/logout` | Sessão/cookie + Origin/CSRF | Revoga a sessão. |
| `GET /api/v1/usuarios/me` | Bearer | Identidade mínima da conta. |
| `GET /api/v1/perfil/me` | Bearer | Perfil com ETag. |
| `PATCH /api/v1/perfil/me` | Bearer + `If-Match` | Atualização concorrente do Perfil. |
| `POST /api/v1/importacoes/locais/previa` | Bearer | Prévia sem gravação dos dados locais consentidos. |
| `POST /api/v1/importacoes/locais` | Bearer | Confirmação idempotente da importação. |
| `GET /api/v1/importacoes/locais/{id}` | Bearer | Recibo isolado por conta. |
| `GET /api/v1/ia/status` | Bearer | Estado seguro sem chave de provedor. |
| `GET/POST /api/v1/ia/triagem` | Bearer | Consultar/responder triagem; dados cifrados. |
| `GET/POST /api/v1/ia/treinos` | Bearer | Listar ou gerar planos personalizados. |

GraphQL: queries `treinos`, `treino`, `sessaoAtiva`, `historico`, `progressoSemanal`, `relatorio`; mutations `iniciarSessao`, `atualizarExercicios`, `concluirSessao`, `descartarSessao`. Todas exigem sessão autenticada e filtram os recursos pela conta. A definição exata de campos está no SDL versionado.

Exemplos sem segredos:

```http
GET /api/v1/perfil/me
Authorization: Bearer <access-token>
```

```http
PATCH /api/v1/perfil/me
Authorization: Bearer <access-token>
If-Match: "0"
Content-Type: application/json

{"objetivo":"saude","nivel":"iniciante","diasTreino":3,"tempoTreino":30}
```

```json
{"data":{"progressoSemanal":{"meta":3,"percentual":0,"resumo":{"sessoes":0,"sessoesSemDuracao":0}}}}
```

Use a coleção `docs/postman/treinaai.postman_collection.json` para demonstração. Exemplos de triagem nunca devem substituir respostas verdadeiras do usuário.

## 7. Banco de dados e persistência

O diagrama abaixo representa as relações da migração inicial e da migração de IA. Chaves e restrições completas permanecem nos arquivos de migration.

```mermaid
erDiagram
  USUARIOS ||--|| PERFIS : possui
  PERFIS ||--o| PREFERENCIAS_TREINO : define
  PERFIS ||--o{ PERFIL_EQUIPAMENTOS : informa
  PERFIS ||--o| LIMITACOES_PERFIL : cifra
  USUARIOS ||--o{ SESSOES_AUTENTICACAO : autentica
  USUARIOS ||--o{ SESSOES_TREINO : executa
  TREINOS ||--|{ TREINO_VERSOES : versiona
  TREINO_VERSOES ||--o{ TREINO_EXERCICIOS : organiza
  EXERCICIOS ||--o{ TREINO_EXERCICIOS : associa
  USUARIOS ||--o{ PLANOS_PERSONALIZADOS : gera
  PLANOS_PERSONALIZADOS ||--o{ TREINOS : publica
  USUARIOS ||--o| TRIAGENS_PRONTIDAO : responde
  USUARIOS ||--o{ IMPORTACOES_LOCAIS : importa
  USUARIOS ||--o{ OUTBOX_EVENTOS : produz
```

Histórico está nas sessões concluídas. `duracao_ms IS NULL` representa duração desconhecida; zero é conhecido. Migrações e seeds são executadas duas vezes no teste isolado para verificar repetibilidade. O banco persistente treinaai não foi provisionado por falta de credencial administrativa autorizada; nenhum banco compartilhado foi alterado.

## 8. Segurança e autenticação

Cadastro/login usam Argon2id. Access JWT é curto; refresh opaco é armazenado somente como digest e entregue em cookie HttpOnly com rotação/revogação. Origin e cabeçalho CSRF são verificados em rotas de autenticação. `ValidationPipe` rejeita propriedades extras. O token é validado contra estado revogado. Recursos do catálogo, Perfil, sessões e relatórios são filtrados pela identidade do servidor. Campos de limitações e respostas da triagem são cifrados em repouso pela chave local. Segredos não são documentados, commitados, ou incluídos na coleção Postman.

Dados enviados ao Gemini omitem nome, e-mail, identificadores, peso e texto de limitações. Requisitos de triagem são avaliados deterministicamente antes da chamada externa. O endpoint ainda não representa aconselhamento clínico.

## 9. Integrações externas

### Google Gemini

SDK `@google/genai`, adaptador configurável pelo modelo/env, saída JSON estruturada, timeout, limite de tokens, frequência por conta e validação local independente do schema remoto. A lista de exercícios é uma allowlist de backend; código, instruções e equipamentos são verificados novamente antes da persistência. A configuração atual não contém chave: integração real não foi chamada. Testes usam provider de fixture via override do Nest e são explicitamente testes, não geração de IA.

Variáveis: `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_API_URL` opcional HTTPS, `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_OUTPUT_TOKENS`, `IA_GERACOES_POR_HORA`.

### Europe PMC

REST público `GET /search` com `format=json`, `resultType=core`, metadados e abstract quando disponível; cache de 30 minutos e timeout de 7 segundos. Resultados exibidos conservam identificadores e URLs recebidos. O abstract não equivale ao texto integral; a indicação Open Access vem do registro retornado. Sem abstracts relevantes, a geração é bloqueada. A chamada em tempo real não foi validada neste ambiente por indisponibilidade de rede; testes unitários de mapeamento e falha são fixtures automatizadas.

## 10. Infraestrutura e deploy

Dockerfile e Compose definem PostgreSQL 18/pgvector, RabbitMQ, API e migração explícita, com volumes e healthchecks. Docker não está instalado neste ambiente; caminho Compose não foi executado. PostgreSQL nativo permanece ativo, sem intervenção. A extensão pgvector tem migration separada e não é pré-requisito. Processo atual é monólito modular, não microsserviços independentes.

Backup recomendado: `pg_dump --format=custom --file=treinaai.dump --dbname="$DATABASE_URL"` em armazenamento protegido; restaure em banco exclusivo vazio com `pg_restore --dbname="$DATABASE_URL" treinaai.dump`, confira contagens e `GET /api/ready` antes de direcionar tráfego. Preserve também a chave de cifragem em cofre separado; sem ela, campos cifrados não são recuperáveis. Os comandos são procedimento recomendado, não uma operação realizada.

## 11. Testes e qualidade

Resultados da execução final neste ambiente. Resultados executados anteriormente pelo solicitante e registrados no prompt não são recontados nesta tabela.

| Validação | Resultado desta execução |
| --- | --- |
| Testes unitários backend (`npm test`) | 7 aprovados, 0 falhas, 0 ignorados. |
| Integração PostgreSQL/API/GraphQL/Socket.IO/IA (`npm run test:db`) | 2 aprovados, 0 falhas, 0 ignorados. Migrações e seeds executadas duas vezes; segunda migração não encontrou pendências. |
| Teste integrado Chrome (`npm run test:browser`) | Roteiro passou: modo local/autenticado, importação, perfil, sessão entre contextos, conclusão, indisponibilidade, cinco páginas em 390/900/1440 px e entradas federadas. Console sem erros. |
| Builds backend/Shell/React/Vue | 4 aprovados. Os três builds Vite reportaram somente avisos de callbacks longos do plugin Federation/Rolldown. |
| Linters disponíveis | Shell e React aprovados. Vue e backend não definem script lint. |
| Medição exploratória | Loopback + cluster efêmero, 3 aquecimentos e 20 chamadas sequenciais por operação: REST status mediana 5,17 ms/p95 6,53 ms; GraphQL catálogo autenticado 11,07/13,78 ms; GraphQL progresso semanal autenticado 11,01/14,64 ms. Não é benchmark de produção ou concorrência. |
| Auditoria npm de produção | `npm audit --omit=dev`: 1 alta em `@graphql-tools/utils` e 3 moderadas em `glob`, `minimatch` e `node-pg-migrate`. O reparo automático do migrador propõe versão major anterior; a árvore foi mantida para evitar downgrade incompatível sem análise e suíte adicional. |
| RabbitMQ real | Não executado sem broker. |
| Gemini real | Não executado sem chave. |
| Europe PMC real | Não validado ao vivo nesta rede. |
| PostgreSQL persistente | Não configurado sem credencial administrativa. |

Medições de desempenho não devem ser inferidas de um único teste de integração; se incluídas, registrar hardware, versões, número de amostras, aquecimento, percentis, ambiente de banco e concorrência.

## 12. Cronograma planejado versus realizado

Data limite informada pelo projeto: 29/11/2026. As datas das fases anteriores não estão demonstradas por evidência neste documento e não são inferidas. A entrega atual adiciona integração Gemini/Europe PMC, triagem, testes e documentação ao MVP; dependências externas e banco persistente permanecem pontos de intervenção.

## 13. Desafios técnicos e aprendizados

Testes com PostgreSQL isolado revelaram erros em consulta lateral do catálogo, tipos JSON/JSONB e posição de parâmetro após incluir isolamento de conta. A correção foi validar novamente a integração sobre cluster temporário, sem conectar ao PostgreSQL compartilhado. Persistir treino IA no catálogo versionado já existente permite reutilizar execução, histórico e métricas, mantendo ownership.

## 14. Limitações e evolução futura

- Provisionar base persistente e usuários exclusivos com administrador autorizado.
- Configurar chave Gemini por ambiente privado e revisar limites/termos do plano Google antes da demonstração.
- Validar consulta real Europe PMC em rede acessível.
- Executar testes RabbitMQ com vhost exclusivo.
- Implementar armazenamento distribuído do rate limit antes de múltiplas réplicas.
- Revisão humana, recomendações clínicas, usuários menores e IA avançada não estão implementados.
- Revisar privacidade, retenção, consentimento, política de dados e requisitos regulatórios antes de uso público.
- Resolver vulnerabilidades transitivas da árvore npm de modo compatível e testar a cadeia GraphQL/migrações antes de produção.

## 15. Referências

- NestJS: https://docs.nestjs.com/
- PostgreSQL: https://www.postgresql.org/docs/
- Google Gemini modelos: https://ai.google.dev/gemini-api/docs/models
- Google Gemini saída estruturada: https://ai.google.dev/gemini-api/docs/structured-output
- Google Gemini preços/limites: https://ai.google.dev/gemini-api/docs/pricing e https://ai.google.dev/gemini-api/docs/rate-limits
- Europe PMC REST: https://dev.europepmc.org/RestfulWebService
- React: https://react.dev/
- Vue: https://vuejs.org/guide/
- Socket.IO: https://socket.io/docs/v4/
- RabbitMQ: https://www.rabbitmq.com/docs
- OpenAPI: https://spec.openapis.org/oas/latest.html
