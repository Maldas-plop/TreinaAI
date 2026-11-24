
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { ambiente } from '../../config/ambiente'

export function cifrar(texto: string, usuarioId: string) {
  const nonce = randomBytes(12)
  const cifra = createCipheriv('aes-256-gcm', ambiente().profileKey, nonce)
  cifra.setAAD(Buffer.from(usuarioId))
  const conteudo = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()])
  return Buffer.concat([nonce, cifra.getAuthTag(), conteudo])
}

export function decifrar(valor: Buffer, usuarioId: string) {
  const cifra = createDecipheriv('aes-256-gcm', ambiente().profileKey, valor.subarray(0, 12))
  cifra.setAAD(Buffer.from(usuarioId))
  cifra.setAuthTag(valor.subarray(12, 28))
  return Buffer.concat([cifra.update(valor.subarray(28)), cifra.final()]).toString('utf8')
}
