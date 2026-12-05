import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto'
import type { PortalProgram } from './programs'

/* Session token for the Scholars and Network portals. Same design as
   lib/researchSession.ts: minted only after the emailed code is verified,
   stored in an httpOnly cookie, AES-256-GCM so it can't be read or forged.
   The program is part of both the key derivation and the payload, so a
   Scholars session can never be used against the Network portal. */

const stripeSecretKey = process.env.STRIPE_SECRET_KEY
if (!stripeSecretKey) throw new Error('STRIPE_SECRET_KEY is not set')

export const PORTAL_SESSION_MAX_AGE = 7 * 24 * 60 * 60 // 7 days
export const portalCookieName = (program: PortalProgram) => `gwags_${program}_session`

const keys = new Map<string, Buffer>()
function deriveKey(program: PortalProgram): Buffer {
  let k = keys.get(program)
  if (!k) {
    k = Buffer.from(hkdfSync('sha256', stripeSecretKey as string, Buffer.from('gwags-portal'), Buffer.from(`gwags:portal-session:${program}:v1`), 32))
    keys.set(program, k)
  }
  return k
}

export function createPortalSession(program: PortalProgram, email: string, draftId: string): string {
  const iv = randomBytes(12)
  const payload = { program, email, draftId, exp: Math.floor(Date.now() / 1000) + PORTAL_SESSION_MAX_AGE }
  const cipher = createCipheriv('aes-256-gcm', deriveKey(program), iv)
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return `${iv.toString('base64url')}.${ct.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
}

export function verifyPortalSession(program: PortalProgram, token: string | undefined | null): { email: string; draftId: string } | null {
  if (!token) return null
  try {
    const [ivB, ctB, tagB] = token.split('.')
    if (!ivB || !ctB || !tagB) return null
    const iv = Buffer.from(ivB, 'base64url'); const tag = Buffer.from(tagB, 'base64url')
    if (iv.length !== 12 || tag.length !== 16) return null
    const d = createDecipheriv('aes-256-gcm', deriveKey(program), iv)
    d.setAuthTag(tag)
    const p = JSON.parse(Buffer.concat([d.update(Buffer.from(ctB, 'base64url')), d.final()]).toString('utf8'))
    if (p.program !== program || typeof p.email !== 'string' || typeof p.draftId !== 'string') return null
    if (typeof p.exp !== 'number' || Math.floor(Date.now() / 1000) > p.exp) return null
    return { email: p.email, draftId: p.draftId }
  } catch {
    return null
  }
}
