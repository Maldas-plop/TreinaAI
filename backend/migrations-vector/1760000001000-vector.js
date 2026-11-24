
exports.up = (pgm) => {
  pgm.sql('CREATE EXTENSION IF NOT EXISTS vector')
}
