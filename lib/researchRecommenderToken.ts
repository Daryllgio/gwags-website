import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'crypto'

/* Signed, encrypted, expiring token embedded in the private link emailed to an
   applicant's recommender. Carries the recommender row id so the upload handler
   can find it without any account. Same AES-256-GCM + HKDF(STRIPE_SECRET_KEY)
   construction as portalToken/researchSession, with its own purpose string. The
   `jti` is stored on the recommender row (token_jti); re-inviting mints a fresh
   jti, which silently invalidates any older link. */

const stripeSecretKey = process.env.STRIPE_SECRET_KEY
if (!stripeSecretKey) throw new Error('STRIPE_SECRET_KEY is not set')

const TOKEN_TTL_SECONDS = 60 * 24 * 60 * 60 // 60 days — covers the whole cycle
const HKDF_SALT = Buffer.from('gwags-research-application')
const HKDF_INFO = Buffer.from('gwags:research-recommender-token:v1')

let cachedKey: Buffer | null = null
function deriveKey(): Buffer {
  if (!cachedKey) cachedKey = Buffer.from(hkdfSync('sha256', stripeSecretKey as string, HKDF_SALT, HKDF_INFO, 32))
  return cachedKey
}

interface Payload { rid: string; jti: string; exp: number }

export function createRecommenderToken(recommenderId: string): { token: string; jti: string } {
  const key = deriveKey()
  const iv = randomBytes(12)
  const jti = randomUUID()
  const payload: Payload = { rid: recommenderId, jti, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  const token = `${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${authTag.toString('base64url')}`
  return { token, jti }
}

export function verifyRecommenderToken(token: string | undefined | null): { recommenderId: string; jti: string } | null {
  if (!token) return null
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const iv = Buffer.from(parts[0], 'base64url')
    const ciphertext = Buffer.from(parts[1], 'base64url')
    const authTag = Buffer.from(parts[2], 'base64url')
    if (iv.length !== 12 || authTag.length !== 16) return null
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(), iv)
    decipher.setAuthTag(authTag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
    const payload = JSON.parse(plaintext) as Partial<Payload>
    if (typeof payload.rid !== 'string' || !payload.rid) return null
    if (typeof payload.jti !== 'string' || !payload.jti) return null
    if (typeof payload.exp !== 'number' || Math.floor(Date.now() / 1000) > payload.exp) return null
    return { recommenderId: payload.rid, jti: payload.jti }
  } catch {
    return null
  }
}
