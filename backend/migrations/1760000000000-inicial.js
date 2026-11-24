
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE usuarios (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text NOT NULL UNIQUE CHECK (email = lower(email)),
      senha_hash text NOT NULL,
      criado_em timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE sessoes_autenticacao (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira_em timestamptz NOT NULL,
      revogada_em timestamptz
    );
    CREATE INDEX sessoes_auth_usuario ON sessoes_autenticacao(usuario_id);
    CREATE INDEX sessoes_auth_expiracao ON sessoes_autenticacao(expira_em);
    CREATE TABLE tokens_renovacao (
      digest bytea PRIMARY KEY,
      sessao_id uuid NOT NULL REFERENCES sessoes_autenticacao(id) ON DELETE CASCADE,
      usado_em timestamptz
    );
    CREATE INDEX tokens_renovacao_sessao ON tokens_renovacao(sessao_id);

    CREATE TABLE perfis (
      usuario_id uuid PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
      nome text CHECK (length(nome) BETWEEN 1 AND 100),
      idade smallint CHECK (idade BETWEEN 1 AND 120),
      peso_kg numeric CHECK (peso_kg BETWEEN 1 AND 300),
      fuso text,
      versao integer NOT NULL DEFAULT 0 CHECK (versao >= 0)
    );
    CREATE TABLE preferencias_treino (
      usuario_id uuid PRIMARY KEY REFERENCES perfis(usuario_id) ON DELETE CASCADE,
      objetivo text CHECK (objetivo IN ('emagrecimento', 'hipertrofia', 'condicionamento', 'saude')),
      nivel text CHECK (nivel IN ('iniciante', 'intermediario', 'avancado')),
      local_treino text CHECK (local_treino IN ('casa', 'academia', 'ambos')),
      dias_treino smallint CHECK (dias_treino BETWEEN 1 AND 7),
      tempo_treino smallint CHECK (tempo_treino IN (15, 30, 45, 60, 90))
    );
    CREATE TABLE equipamentos (
      codigo text PRIMARY KEY,
      nome text NOT NULL UNIQUE
    );
    CREATE TABLE perfil_equipamentos (
      usuario_id uuid REFERENCES perfis(usuario_id) ON DELETE CASCADE,
      codigo text REFERENCES equipamentos(codigo),
      PRIMARY KEY (usuario_id, codigo)
    );
    CREATE TABLE limitacoes_perfil (
      usuario_id uuid PRIMARY KEY REFERENCES perfis(usuario_id) ON DELETE CASCADE,
      cifrado bytea NOT NULL
    );

    CREATE TABLE exercicios (
      id integer PRIMARY KEY,
      nome text NOT NULL
    );
    CREATE TABLE treinos (
      id integer PRIMARY KEY,
      nome text NOT NULL,
      categoria text NOT NULL,
      descricao text NOT NULL,
      nivel text NOT NULL,
      estimativa_minutos smallint NOT NULL CHECK (estimativa_minutos > 0)
    );
    CREATE TABLE treino_versoes (
      id text PRIMARY KEY,
      treino_id integer NOT NULL REFERENCES treinos(id),
      numero integer NOT NULL CHECK (numero > 0),
      UNIQUE (treino_id, numero)
    );
    CREATE TABLE treino_exercicios (
      versao_id text REFERENCES treino_versoes(id),
      posicao integer CHECK (posicao >= 0),
      exercicio_id integer NOT NULL REFERENCES exercicios(id),
      series integer NOT NULL CHECK (series > 0),
      repeticoes text NOT NULL,
      descanso text NOT NULL,
      PRIMARY KEY (versao_id, posicao)
    );

    CREATE TABLE sessoes_treino (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      cliente_sessao_id text NOT NULL,
      versao_treino_id text REFERENCES treino_versoes(id),
      treino_legado_id integer CHECK (treino_legado_id > 0),
      nome text NOT NULL,
      estado text NOT NULL CHECK (estado IN ('ATIVA', 'CONCLUIDA', 'DESCARTADA')),
      origem text NOT NULL CHECK (origem IN ('API', 'LOCAL')),
      inicio timestamptz,
      termino timestamptz,
      duracao_ms bigint CHECK (duracao_ms >= 0),
      concluidos integer NOT NULL DEFAULT 0 CHECK (concluidos >= 0),
      total integer NOT NULL CHECK (total >= concluidos),
      revisao integer NOT NULL DEFAULT 1 CHECK (revisao > 0),
      UNIQUE (usuario_id, cliente_sessao_id),
      UNIQUE (id, versao_treino_id),
      CHECK (termino IS NULL OR inicio IS NULL OR termino >= inicio),
      CHECK ((estado = 'ATIVA' AND termino IS NULL AND inicio IS NOT NULL)
        OR (estado <> 'ATIVA' AND termino IS NOT NULL))
    );
    CREATE UNIQUE INDEX sessao_ativa_por_usuario ON sessoes_treino(usuario_id) WHERE estado = 'ATIVA';
    CREATE INDEX sessao_historico ON sessoes_treino(usuario_id, termino DESC, id DESC)
      WHERE estado = 'CONCLUIDA';
    CREATE TABLE sessao_exercicios (
      sessao_id uuid,
      versao_treino_id text NOT NULL,
      posicao integer,
      PRIMARY KEY (sessao_id, posicao),
      FOREIGN KEY (sessao_id, versao_treino_id)
        REFERENCES sessoes_treino(id, versao_treino_id) ON DELETE CASCADE,
      FOREIGN KEY (versao_treino_id, posicao) REFERENCES treino_exercicios(versao_id, posicao)
    );

    CREATE TABLE importacoes_locais (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      chave text NOT NULL,
      digest bytea NOT NULL,
      resultado jsonb NOT NULL DEFAULT '{}',
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (usuario_id, chave)
    );
    CREATE TABLE outbox_eventos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      tipo text NOT NULL,
      recurso_id uuid NOT NULL,
      revisao integer NOT NULL,
      ocorrido_em timestamptz NOT NULL DEFAULT now(),
      publicado_em timestamptz,
      entregue_em timestamptz
    );
    CREATE INDEX outbox_pendente ON outbox_eventos(ocorrido_em) WHERE publicado_em IS NULL;
  `)
}
