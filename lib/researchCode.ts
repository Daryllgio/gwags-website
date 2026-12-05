import 'server-only'
import { createHmac, hkdfSync, randomInt, timingSafeEqual } from 'crypto'

/* One-time email access codes for the Research application. The plaintext code
   is emailed to the applicant and never stored; only a keyed HMAC of it is kept
   in research_application_codes. The HMAC key is derived from STRIPE_SECRET_KEY
   (same key-material choice as portalToken/researchSession) so even a full DB
   leak doesn't let an attacker precompute the 1,000,000 possible 6-digit codes
   without the server secret. */

const stripeSecretKey = process.env.STRIPE_SECRET_KEY
if (!stripeSecretKey) throw new Error('STRIPE_SECRET_KEY is not set')

const HKDF_SALT = Buffer.from('gwags-research-application')
const HKDF_INFO = Buffer.from('gwags:research-code-hmac:v1')

export const CODE_TTL_MS = 10 * 60 * 1000          // code valid for 10 minutes
export const CODE_RESEND_COOLDOWN_MS = 45 * 1000   // min gap between code sends
export const CODE_MAX_ATTEMPTS = 6                 // verify attempts per code

let cachedKey: Buffer | null = null
function deriveKey(): Buffer {
  if (!cachedKey) {
    cachedKey = Buffer.from(hkdfSync('sha256', stripeSecretKey as string, HKDF_SALT, HKDF_INFO, 32))
  }
  return cachedKey
}

/** Cryptographically-random 6-digit code, zero-padded ("000000"–"999999"). */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function hashCode(code: string): string {
  return createHmac('sha256', deriveKey()).update(code).digest('hex')
}

/** Constant-time compare of a submitted code against a stored hash. */
export function verifyCode(code: string, storedHash: string): boolean {
  const a = Buffer.from(hashCode(code), 'hex')
  const b = Buffer.from(storedHash, 'hex')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}
