
const assert = require('node:assert/strict')
const { randomBytes, randomUUID } = require('node:crypto')
const { test } = require('node:test')
const { buildSchema, parse, validate, specifiedRules } = require('graphql')
const { readFileSync } = require('node:fs')
const { fusoValido } = require('../dist/modules/metricas/fuso')
const { limitarConsulta } = require('../dist/graphql/limites')

process.env.DATABASE_URL = 'postgres://unused:unused@127.0.0.1/treinaai_test'
process.env.JWT_SECRET = randomBytes(32).toString('base64')
process.env.PROFILE_ENCRYPTION_KEY = randomBytes(32).toString('base64')

test('fuso horário IANA e limites de GraphQL', () => {
  assert.equal(fusoValido('America/Sao_Paulo'), 'America/Sao_Paulo')
  assert.throws(() => fusoValido('+03:00'))
  assert.throws(() => fusoValido('fuso-invalido'))
  const schema = buildSchema(readFileSync('dist/schema.graphql', 'utf8'))
  assert.equal(validate(schema, parse('{ treinos { id } }'), [...specifiedRules, limitarConsulta]).length, 0)
  const selecoes = Array.from({ length: 205 }, (_, indice) => 'a' + indice + ': id').join(' ')
  assert.ok(validate(schema, parse('{ treinos { ' + selecoes + ' } }'), [...specifiedRules, limitarConsulta]).length)
})

test('limitações autenticadas pelo identificador do usuário', () => {
  const { cifrar, decifrar } = require('../dist/modules/perfil/cifra')
  const usuario = randomUUID()
  const original = 'Texto de teste'
  const cifrado = cifrar(original, usuario)
  assert.equal(decifrar(cifrado, usuario), original)
  assert.throws(() => decifrar(cifrado, randomUUID()))
  assert.notDeepEqual(cifrar(original, usuario), cifrado)
})
