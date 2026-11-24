
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { argon2id, hash, verify } from 'argon2'
import { createHash, randomBytes } from 'node:crypto'
import { ambiente } from '../../config/ambiente'
import { Database } from '../../database/database'

const issuer = 'treinaai'
const audience = 'treinaai-web'
export const validadeAcesso = 600
export const validadeRenovacao = 30 * 24 * 60 * 60

export interface Identidade {
  usuarioId: string
  sessaoId: string
  expiraEm: number
}

function digest(token: string) {
  return createHash('sha256').update(token).digest()
}

function novaRenovacao() {
  return randomBytes(32).toString('base64url')
}

@Injectable()
export class AuthService {
  private readonly senhaAlternativa = this.hashSenha(randomBytes(32).toString('base64url'))

  constructor(private readonly db: Database, private readonly jwt: JwtService) {}

  private hashSenha(senha: string) {
    return hash(senha, { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 })
  }

  async cadastrar(email: string, senha: string) {
    const senhaHash = await this.hashSenha(senha)
    const resultado = await this.db.query<{ id: string; email: string }>(`
      INSERT INTO usuarios (email, senha_hash)
      VALUES ($1, $2)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email
    `, [email.trim().toLowerCase(), senhaHash])
    if (!resultado.rows[0]) throw new ConflictException('Não foi possível criar esta conta.')
    return resultado.rows[0]
  }

  private async emitir(usuarioId: string, sessaoId: string, refresh: string) {
    const token = await this.jwt.signAsync({ sid: sessaoId }, {
      secret: ambiente().jwtSecret,
      algorithm: 'HS256',
      issuer,
      audience,
      subject: usuarioId,
      expiresIn: validadeAcesso,
    })
    return { token, refresh, usuarioId, expiresIn: validadeAcesso }
  }

  async login(email: string, senha: string) {
    const { rows: [usuario] } = await this.db.query<{ id: string; senha_hash: string }>(
      'SELECT id, senha_hash FROM usuarios WHERE email = $1',
      [email.trim().toLowerCase()],
    )
    const valido = await verify(usuario?.senha_hash ?? await this.senhaAlternativa, senha)
    if (!usuario || !valido) throw new UnauthorizedException('Credenciais inválidas.')

    const refresh = novaRenovacao()
    const sessao = await this.db.transacao(async (cliente) => {
      const { rows: [criada] } = await cliente.query<{ id: string }>(`
        INSERT INTO sessoes_autenticacao (usuario_id, expira_em)
        VALUES ($1, now() + $2 * interval '1 second')
        RETURNING id
      `, [usuario.id, validadeRenovacao])
      await cliente.query(
        'INSERT INTO tokens_renovacao VALUES ($1, $2, NULL)',
        [digest(refresh), criada.id],
      )
      return criada.id
    })
    return this.emitir(usuario.id, sessao, refresh)
  }

  async renovar(anterior: string | undefined) {
    if (!anterior || !/^[A-Za-z0-9_-]{43}$/.test(anterior)) {
      throw new UnauthorizedException('Sessão indisponível.')
    }

    const refresh = novaRenovacao()
    const sessao = await this.db.transacao(async (cliente) => {
      const { rows: [registro] } = await cliente.query<{
        id: string
        usuario_id: string
        usado_em: Date | null
      }>(`
        SELECT s.id, s.usuario_id, t.usado_em
        FROM tokens_renovacao t
        JOIN sessoes_autenticacao s ON s.id = t.sessao_id
        WHERE t.digest = $1 AND s.revogada_em IS NULL AND s.expira_em > now()
        FOR UPDATE OF s, t
      `, [digest(anterior)])
      if (!registro) return null

      if (registro.usado_em) {
        await cliente.query('UPDATE sessoes_autenticacao SET revogada_em = now() WHERE id = $1', [registro.id])
        return null
      }

      await cliente.query('UPDATE tokens_renovacao SET usado_em = now() WHERE digest = $1', [digest(anterior)])
      await cliente.query('INSERT INTO tokens_renovacao VALUES ($1, $2, NULL)', [digest(refresh), registro.id])
      return registro
    })

    if (!sessao) throw new UnauthorizedException('Sessão indisponível.')
    return this.emitir(sessao.usuario_id, sessao.id, refresh)
  }

  async logout(refresh: string | undefined, acesso?: string) {
    const cookieValido = !!refresh && /^[A-Za-z0-9_-]{43}$/.test(refresh)
    if (acesso) {
      const identidade = await this.validar(acesso)
      return this.db.transacao(async (cliente) => {
        await cliente.query('UPDATE sessoes_autenticacao SET revogada_em = now() WHERE id = $1', [identidade.sessaoId])
        if (!cookieValido) return false

        const { rowCount } = await cliente.query(
          'SELECT 1 FROM tokens_renovacao WHERE digest = $1 AND sessao_id = $2',
          [digest(refresh!), identidade.sessaoId],
        )
        return Boolean(rowCount)
      })
    }
    if (!cookieValido) return true

    await this.db.query(`
      UPDATE sessoes_autenticacao s SET revogada_em = now()
      FROM tokens_renovacao t
      WHERE s.id = t.sessao_id AND t.digest = $1 AND s.revogada_em IS NULL
    `, [digest(refresh!)])
    return true
  }

  async validar(token: string | undefined): Promise<Identidade> {
    if (!token) throw new UnauthorizedException('Autenticação necessária.')

    let claims: { sub: string; sid: string; exp: number }
    try {
      claims = await this.jwt.verifyAsync(token, {
        secret: ambiente().jwtSecret,
        algorithms: ['HS256'],
        issuer,
        audience,
      })
    } catch {
      throw new UnauthorizedException('Sessão inválida ou expirada.')
    }

    const { rowCount } = await this.db.query(`
      SELECT 1 FROM sessoes_autenticacao
      WHERE id = $1 AND usuario_id = $2 AND revogada_em IS NULL AND expira_em > now()
    `, [claims.sid, claims.sub])
    if (!rowCount) throw new UnauthorizedException('Sessão revogada.')
    return { usuarioId: claims.sub, sessaoId: claims.sid, expiraEm: claims.exp }
  }
}
