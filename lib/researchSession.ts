import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto'

/* Session token for the Research application's resumable, account-less flow.
   Ownership of the applicant's inbox is what authenticates them: a one-time
   code is emailed and verified (see /api/apply/research/verify), and only then
   is this token minted and stored in an httpOnly cookie. It carries just the
   applicant's email and their draft id, encrypted + authenticated so neither
   can be read or tampered with client-side.

   Reuses STRIPE_SECRET_KEY as the key material (already required in every
   environment — same choice as lib/portalToken.ts) via HKDF with a distinct,
   purpose-specific info string, so this key can never be confused with the
   portal-access one or the raw Stripe key. AES-256-GCM = authenticated
   encryption in one step. */

const stripeSecretKey = process.env.STRIPE_SECRET_KEY
if (!stripeSecretKey) throw new Error('STRIPE_SECRET_KEY is not set')

export const RESEARCH_SESSION_COOKIE = 'gwags_research_session'
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days
const HKDF_SALT = Buffer.from('gwags-research-application')
const HKDF_INFO = Buffer.from('gwags:research-session-token:v1')

let cachedKey: Buffer | null = null
function deriveKey(): Buffer {
  if (!cachedKey) {
    cachedKey = Buffer.from(hkdfSync('sha256', stripeSecretKey as string, HKDF_SALT, HKDF_INFO, 32))
  }
  return cachedKey
}

interface SessionPayload {
  email: string
  draftId: string
  exp: number
}

export function createSessionToken(email: string, draftId: string): string {
  const key = deriveKey()
  const iv = randomBytes(12)
  const payload: SessionPayload = {
    email,
    draftId,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  }
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${authTag.toString('base64url')}`
}

/* Returns the session only if the token decrypts, authenticates, and hasn't
   expired. Any failure fails closed (null), never throws. */
export function verifySessionToken(token: string | undefined | null): { email: string; draftId: string } | null {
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

    const payload = JSON.parse(plaintext) as Partial<SessionPayload>
    if (typeof payload.email !== 'string' || !payload.email) return null
    if (typeof payload.draftId !== 'string' || !payload.draftId) return null
    if (typeof payload.exp !== 'number' || Math.floor(Date.now() / 1000) > payload.exp) return null

    return { email: payload.email, draftId: payload.draftId }
  } catch {
    return null
  }
}

export const RESEARCH_SESSION_MAX_AGE = TOKEN_TTL_SECONDS
