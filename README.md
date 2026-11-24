
# TreinaAí

Aplicação de treinamento com uma Shell React em `5173`, Treinos e Perfil em React em `5174` e Progresso e Relatórios em Vue em `5175`. O Module Federation preserva as entradas independentes. A API NestJS em `3000` é um monólito modular sobre Express. PostgreSQL guarda os dados da conta e o catálogo. RabbitMQ entrega notificações da outbox ao gateway Socket.IO.

A Shell oferece modo local e modo autenticado. O modo local mantém os dados apenas no navegador. Uma conta autenticada consulta somente os dados da conta. A importação exige confirmação, identifica registros sem duração e preserva os dados de origem. A aplicação usa o Design System compartilhado em todos os modos.

## Pré-requisitos

- Node.js 26 LTS ou Node.js 24 LTS a partir de 24.12 e npm.
- PostgreSQL 18 para execução nativa, ou um ambiente Docker com Compose.
- RabbitMQ para notificações entre dispositivos. O banco e a API continuam utilizáveis quando o broker está indisponível.
- Chrome ou Chromium para os testes de navegador. Use `CHROME_PATH` se o executável estiver fora do caminho padrão.
- pgvector é opcional. As funções atuais não dependem dele.

Instale as dependências com `npm ci` em `backend`, `shell`, `frontend-react` e `frontend-vue`. As versões emparelhadas constam dos lockfiles.

## PostgreSQL nativo

Use uma base e credenciais exclusivas. Um administrador pode executar os comandos abaixo em uma sessão psql já autorizada. Os comandos criam somente recursos novos. Se um nome já existir, confirme a propriedade antes de prosseguir.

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

Copie `backend/.env.example` para `backend/.env`. Use senhas próprias e escape caracteres reservados em URLs. Gere separadamente cada chave de 32 bytes em base64 com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` e grave o resultado somente no ambiente privado. Guarde um backup protegido da chave de criptografia do perfil.

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL da aplicação com o usuário treinaai_app. |
| `MIGRATION_DATABASE_URL` | Conexão exclusiva para migrações e seed como treinaai_migrador. |
| `JWT_SECRET` | Chave de assinatura de acesso, em base64. |
| `PROFILE_ENCRYPTION_KEY` | Chave distinta para cifrar limitações, em base64. |
| `CORS_ORIGINS` | Lista de origens separadas por vírgula. Em produção, use HTTPS. |
| `AMQP_URL` | URL RabbitMQ com vhost dedicado. Opcional no modo degradado. |
| `NODE_ENV` | Ative production atrás de HTTPS para cookies Secure. |
| `HOST` | Endereço de escuta da API. O padrão de desenvolvimento é localhost. |
| `VITE_API_URL` | Opcional em `shell/.env`. O padrão é http://localhost:3000. |

No diretório `backend`:

```sh
npm run db:migrate
npm run db:seed
npm run start:dev
```

Para executar o build, use `npm run build` seguido de `npm start`. Inicie `npm run dev` em cada um dos três diretórios de frontend e abra http://localhost:5173. Para autenticação, use nomes de host do mesmo site na aplicação e na API, com HTTPS em produção.

Se a Shell não resolver um módulo federado após uma atualização das dependências, reinicie o Vite da Shell com `npm run dev -- --force` para refazer o cache de desenvolvimento.

## Docker Compose

Copie `.env.example` da raiz para `.env` e preencha credenciais exclusivas. Use senhas hexadecimais para a interpolação das URLs no Compose. O PostgreSQL e o RabbitMQ ficam na rede do Compose. A porta 5432 do host continua livre para a instalação nativa.

```sh
docker compose config --quiet
docker compose up -d postgres rabbitmq
docker compose run --rm migrar
docker compose up -d api
```

Na imagem PostgreSQL com pgvector, `docker compose run --rm migrar npm run db:vector` aplica separadamente a extensão. O administrador da base precisa ter permissão para criá-la. Mantenha os volumes para preservar dados entre reinicializações.

## Contratos

- REST público em `GET /api/status`, `GET /api/ready` e `/api/v1/auth/{cadastro,login,renovar,logout}`. As rotas de autenticação requerem Origin permitido e o cabeçalho `X-Treina-CSRF: 1`. O refresh só é entregue em cookie HttpOnly.
- REST autenticado em `GET /api/v1/usuarios/me`, `GET/PATCH /api/v1/perfil/me` e `/api/v1/importacoes/locais`. O Perfil usa ETag e If-Match. A importação oferece prévia, confirmação idempotente e consulta de recibo.
- GraphQL em `/graphql`, com schema em `backend/src/schema.graphql`. As consultas paginadas usam cursor. Os períodos seguem o fuso IANA fornecido pelo cliente.
- Socket.IO em `/realtime`. Os eventos `sessao.atualizada`, `sessao.concluida`, `perfil.atualizado` e `importacao.concluida` invalidam a leitura da conta. A sala privada vem da identidade autenticada.
- RabbitMQ usa o exchange topic `treinaai.events`, fila `treinaai.realtime` e DLQ `treinaai.dead`. A publicação espera confirmação. A outbox permanece no PostgreSQL em caso de falha.
- O histórico distingue duração conhecida igual a zero de duração ausente. Registros legados preservam contagens sem reconstruir detalhes que o navegador nunca coletou.

## Testes

Em `backend`, `npm test` executa o build e os testes de unidade. `npm run test:db` cria um cluster PostgreSQL temporário na porta 55432, aplica migrações e seeds duas vezes e executa os testes de integração. Defina `PG_BIN` para o diretório dos binários se necessário. O teste não conecta ao PostgreSQL compartilhado. Em caso de falha, o executor mantém o diretório temporário e informa o caminho dos logs de `initdb`, `postgres`, `pg_ctl` e das ferramentas SQL. Após investigar, remova somente o diretório de diagnóstico indicado pelo próprio teste. Use `npm run test:browser` para incluir o fluxo integrado por navegador com isolamento de contas, modo local e autenticado, portabilidade de sessão entre contextos e teste das cinco rotas em larguras mobile, tablet e desktop.

Em `shell`, `frontend-react` e `frontend-vue`, rode `npm run build`. Os dois projetos React também oferecem `npm run lint`.

Para incluir o teste de falha e recuperação do RabbitMQ, defina `TREINAAI_TEST_AMQP_URL` com a conexão AMQP do vhost exclusivo `treinaai_test`. Sem essa variável, o teste RabbitMQ é marcado como ignorado, não como aprovado. O teste interrompe apenas sua própria conexão por um proxy temporário.

## Limites desta etapa

- A conta precisa de API disponível para salvar alterações. Uma falha de rede não troca a tela autenticada para o modo local.
- Entradas independentes de React e Vue mantêm o comportamento local. A Shell centraliza autenticação e a conexão da conta.
- O rate limit e o gateway são adequados ao processo único desta entrega. Réplicas exigem revisar a topologia RabbitMQ, a entrega por nó e o armazenamento do rate limit.
- O pgvector está preparado como infraestrutura opcional. Recomendações, embeddings, integrações de literatura e IA pertencem a uma etapa posterior.
