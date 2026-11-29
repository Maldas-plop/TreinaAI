# TreinaAí

MVP gratuito de atividade física geral com cinco páginas, modo local e autenticado, histórico, métricas, microfrontends e integrações externas opcionais. A geração personalizada usa triagem determinística e, quando configurada, Gemini com contexto recuperado do Europe PMC. O aplicativo não diagnostica, prescreve tratamento nem substitui profissionais qualificados.

## Arquitetura entregue

- Shell React/Vite em `5173`; navegação, autenticação e composição.
- Microfrontend React/Vite em `5174`; Treinos e Perfil.
- Microfrontend Vue 3/Vite em `5175`; Progresso e Relatórios.
- Module Federation mantém composição e execução independente.
- NestJS 12/Express 5 em `3000`, organizado como monólito modular. A proposta de serviços independentes foi reduzida nesta implantação a um processo único com módulos internos.
- PostgreSQL é fonte persistente. REST atende autenticação, usuário, perfil, IA e importação; GraphQL atende catálogo, sessões, histórico e métricas; Socket.IO envia eventos; RabbitMQ recebe outbox quando disponível.
- `shared/design-system/`, `shared/api/` e `shared/training/` concentram estilos, cliente e contratos locais compartilhados.

O motor de personalização mantém catálogo tipado, planejamento por ciclos de 4/8/12 semanas, registro opcional de desempenho por série e relatórios de evolução. Veja `docs/motor-personalizacao.md` para regras, migrações, rotas e limitações. Migrações novas são aditivas e devem ser executadas explicitamente no banco exclusivo TreinaAí.

## Pré-requisitos e instalação

Use Node.js 26 (ou 24.12+) e npm, conforme os `engines` e lockfiles. Chrome/Chromium é necessário ao teste browser. Docker Compose é opcional; não é requisito para rodar testes do banco efêmero.

Instale as dependências dentro de `backend`, `shell`, `frontend-react` e `frontend-vue`:

```sh
npm ci
```

Configure `backend/.env` copiando `backend/.env.example`; mantenha secrets somente nesse arquivo ignorado. Para desenvolvimento de conta, configure PostgreSQL exclusivo primeiro. As instruções administrativas abaixo criam novos nomes e devem ser executadas pelo administrador em uma sessão autorizada. Não reutilize credenciais de outros projetos.

```sql
CREATE ROLE treinaai_migrador LOGIN;
CREATE ROLE treinaai_app LOGIN;
\password treinaai_migrador
\password treinaai_app
CREATE DATABASE treinaai OWNER treinaai_migrador;
REVOKE ALL ON DATABASE treinaai FROM PUBLIC;
GRANT CONNECT ON DATABASE treinaai TO treinaai_app;
\connect treinaai
GRANT USAGE ON SCHEMA public TO treinaai_app;
ALTER DEFAULT PRIVILEGES FOR ROLE treinaai_migrador IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO treinaai_app;
ALTER DEFAULT PRIVILEGES FOR ROLE treinaai_migrador IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO treinaai_app;
```

Preencha `DATABASE_URL` e `MIGRATION_DATABASE_URL` com a base `treinaai`, usando usuários distintos. Gere `JWT_SECRET` e `PROFILE_ENCRYPTION_KEY` diferentes, ambos com 32 bytes em Base64. A chave de criptografia precisa de backup privado: sem ela as limitações cifradas não podem ser recuperadas.

## Gemini e literatura

O provedor é exclusivamente Google Gemini via SDK oficial `@google/genai`. O modelo padrão configurado é `gemini-3.5-flash-lite`; pode ser substituído por `GEMINI_MODEL` quando o nome estiver disponível para o projeto no Google AI Studio. Chave vazia desativa a geração e o app informa indisponibilidade; treinos demonstrativos continuam disponíveis. Não há ativação de plano pago ou cobrança automática pelo código.

Adquira/configure a chave no Google AI Studio e grave somente em `backend/.env` (`GEMINI_API_KEY`). Não a coloque em variáveis `VITE_*`, frontend, coleção Postman ou Git. Variáveis adicionais: `GEMINI_API_URL` (opcional HTTPS), `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_OUTPUT_TOKENS` e `IA_GERACOES_POR_HORA`. Confira preços, quotas e política de dados da conta Google antes de usar; o plano gratuito pode ter condições de uso de dados distintas.

Europe PMC é consultado em seu endpoint público oficial. A integração usa resultados `core`, guarda cache em memória por 30 minutos e timeout de 7 segundos. Metadados e abstracts recuperados são apresentados com links e identificadores reais; abstract não é artigo integral. Falha externa ou ausência de abstracts impede geração e não cria fontes sintéticas.

Antes da primeira geração é exigida triagem preventiva. Respostas são cifradas e sinais positivos bloqueiam a automação. Uma caixa de consentimento autoriza envio de preferências minimizadas sem nome, e-mail, IDs, peso ou texto de restrição. Lista fechada de exercícios, validação de equipamentos, limites de volume e schema são aplicados pelo backend independentemente do modelo. Trata-se de orientação geral automatizada; não há revisão humana efetiva implementada.

## Migrações e seeds

Em `backend`:

```sh
npm run db:migrate
npm run db:seed
npm run start:dev
```

Use `npm run db:vector` somente se a extensão opcional pgvector estiver autorizada e instalada na base exclusiva TreinaAí. O MVP não depende dela.

## Executar aplicações

Abra quatro terminais, um por diretório:

```sh
npm run start:dev
npm run dev
npm run dev
npm run dev
```

O primeiro executa no `backend`; os demais em `shell`, `frontend-react`, `frontend-vue`. Acesse `http://localhost:5173`. A raiz do projeto não tem package.json orquestrador. Entradas independentes React e Vue continuam disponíveis em `5174` e `5175`.

## Docker Compose

Compose contém PostgreSQL 18/pgvector, RabbitMQ, API e job explícito de migração. Preencha `.env` raiz a partir de `.env.example`, com senhas novas exclusivas e segredos de 32 bytes. Nenhum Docker/WSL é instalado pelo projeto.

```sh
docker compose config --quiet
docker compose up -d postgres rabbitmq
docker compose run --rm migrar
docker compose up -d api
```

O mapeamento não ocupa a porta nativa `5432`; o PostgreSQL do Compose fica na rede interna. Volumes nomeados persistem os dados. Não remova volumes sem backup e autorização.

## Contratos

- REST/OpenAPI: `/api/status`, `/api/ready`, `/api/v1/auth/*`, `/api/v1/usuarios/me`, `/api/v1/perfil/me`, `/api/v1/importacoes/locais*`, `/api/v1/ia/*`, `/api/v1/sessoes/me/:sessaoId/desempenho` e `/api/v1/sessoes/me/:sessaoId/avaliacao`.
- Swagger em desenvolvimento: `http://localhost:3000/docs`; OpenAPI JSON `/docs/openapi.json`.
- GraphQL: `http://localhost:3000/graphql`; SDL em `backend/src/schema.graphql`.
- Socket.IO: `http://localhost:3000/realtime`; eventos `sessao.atualizada`, `sessao.concluida`, `perfil.atualizado`, `importacao.concluida`.
- RabbitMQ usa exchange topic, outbox transacional e DLQ. PostgreSQL continua fonte de verdade; sem broker, evento permanece pendente e status informa degradação.

Veja o inventário em `docs/relatorio-tecnico-mvp.md` e exemplos sem credenciais em `docs/postman/treinaai.postman_collection.json`.

## Testes e qualidade

Em `backend`, `npm test` compila e executa testes unitários. `npm run test:db` inicia cluster temporário isolado na porta `55432`, executa migrations/seeds duas vezes e testes API/DB/Socket.IO/IA; define `PG_BIN` se o binário não estiver no diretório padrão. Em falha, diagnósticos do cluster temporário são preservados e seu caminho é informado. `npm run test:browser` inclui Chrome headless, cinco rotas em três larguras, modo local e autenticado. Para RabbitMQ real, configure `TREINAAI_TEST_AMQP_URL` para vhost exclusivo `treinaai_test`; sem ela o teste não é executado/aprovado.

Em `shell` e `frontend-react`: `npm run lint`. Nos três frontends: `npm run build`. No backend: `npm run build`. Vue não tem script lint instalado. CI está em `.github/workflows/ci.yml`.

## Estado e limitações da entrega

- O banco persistente nativo requer provisionamento administrativo autorizado; testes usam cluster descartável isolado e não consultam outra base.
- Gemini real requer chave privada do usuário; ausência da chave mantém a funcionalidade claramente indisponível. Testes usam fixtures explicitamente de teste.
- Europe PMC requer saída de rede; falha é mostrada sem inventar citações.
- RabbitMQ precisa de broker/vhost TreinaAí para validar entrega real; outbox degradada preserva persistência.
- Docker/Compose, restore, benchmark de produção e escalabilidade horizontal não são alegados como testados até execução nesses ambientes.
- Rate limit de IA é em memória e adequado a um processo; múltiplas réplicas precisam store compartilhado.
- A conta autenticada não alterna silenciosamente para dados locais em falha de API.

## Backup e recuperação

Faça dump custom-format com `pg_dump` para armazenamento protegido e fora do diretório público; preserve a chave de perfil em cofre separado. Valide o dump restaurando em uma base exclusiva vazia com `pg_restore`, confira prontidão e contagens antes de retomar uso. Esta documentação não significa que um backup ou restore foi executado nesta máquina.
