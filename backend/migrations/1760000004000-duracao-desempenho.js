exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE desempenho_series
      ADD COLUMN duracao_realizada_segundos smallint
        CHECK (duracao_realizada_segundos BETWEEN 0 AND 7200);
  `)
}

exports.down = () => {
  throw new Error(
    'A reversão removeria medições de duração já registradas; crie uma migração de arquivamento antes.',
  )
}
