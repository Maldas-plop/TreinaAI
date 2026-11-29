exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE preferencias_treino
      DROP CONSTRAINT preferencias_treino_local_treino_check,
      ADD CONSTRAINT preferencias_treino_local_treino_check
        CHECK (local_treino IN ('casa', 'academia', 'ar_livre', 'ambos'));

    INSERT INTO equipamentos (codigo, nome) VALUES
      ('barra', 'Barra olímpica'),
      ('anilhas', 'Anilhas'),
      ('banco', 'Banco de musculação'),
      ('polia', 'Polias e cabos'),
      ('cardio_maquina', 'Equipamento cardiovascular'),
      ('cadeira', 'Cadeira firme')
    ON CONFLICT (codigo) DO NOTHING;

    ALTER TABLE planos_personalizados
      ADD COLUMN duracao_semanas smallint,
      ADD COLUMN periodizacao text,
      ADD COLUMN inicio_ciclo timestamptz;

    ALTER TABLE planos_personalizados
      ADD CONSTRAINT planos_duracao_semanas_check
        CHECK (duracao_semanas IS NULL OR duracao_semanas IN (4, 8, 12)),
      ADD CONSTRAINT planos_periodizacao_check
        CHECK (periodizacao IS NULL OR periodizacao IN ('linear', 'ondulatoria', 'autorregulada'));

    ALTER TABLE treinos
      ADD COLUMN local_treino text;

    ALTER TABLE treinos
      ADD CONSTRAINT treinos_local_treino_check
        CHECK (local_treino IS NULL OR local_treino IN ('casa', 'academia', 'ar_livre'));

    ALTER TABLE treino_exercicios
      ADD COLUMN caracteristicas jsonb NOT NULL DEFAULT '{}'::jsonb;

    CREATE TABLE desempenho_series (
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      sessao_id uuid NOT NULL,
      versao_treino_id text NOT NULL,
      posicao integer NOT NULL,
      numero_serie smallint NOT NULL CHECK (numero_serie BETWEEN 1 AND 12),
      repeticoes_prescritas smallint CHECK (repeticoes_prescritas BETWEEN 1 AND 100),
      repeticoes_realizadas smallint CHECK (repeticoes_realizadas BETWEEN 0 AND 100),
      carga_kg numeric(7, 2) CHECK (carga_kg BETWEEN 0 AND 1000),
      rpe numeric(3, 1) CHECK (rpe BETWEEN 1 AND 10),
      rir smallint CHECK (rir BETWEEN 0 AND 10),
      dificuldade smallint CHECK (dificuldade BETWEEN 1 AND 5),
      concluida boolean NOT NULL DEFAULT true,
      dor boolean NOT NULL DEFAULT false,
      registrado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (sessao_id, posicao, numero_serie),
      FOREIGN KEY (sessao_id, versao_treino_id)
        REFERENCES sessoes_treino(id, versao_treino_id) ON DELETE CASCADE,
      FOREIGN KEY (versao_treino_id, posicao)
        REFERENCES treino_exercicios(versao_id, posicao),
      CHECK (rpe IS NULL OR rir IS NULL)
    );
    CREATE INDEX desempenho_usuario_data
      ON desempenho_series(usuario_id, registrado_em DESC);

    CREATE TABLE avaliacao_sessoes (
      sessao_id uuid PRIMARY KEY REFERENCES sessoes_treino(id) ON DELETE CASCADE,
      usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      avaliacao smallint CHECK (avaliacao BETWEEN 1 AND 5),
      recuperacao smallint CHECK (recuperacao BETWEEN 1 AND 5),
      dor boolean NOT NULL DEFAULT false,
      desconforto_cifrado bytea,
      criado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX avaliacao_usuario_data
      ON avaliacao_sessoes(usuario_id, criado_em DESC);
  `)
}

exports.down = () => {
  throw new Error(
    'A reversão removeria ciclos e medições já registrados; crie uma migração de arquivamento antes.',
  )
}
