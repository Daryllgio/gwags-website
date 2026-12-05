import { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { db } from '@/lib/db/client'
import { portalCodes } from '@/lib/db/schema'
import { verifyCode, normalizeEmail, CODE_MAX_ATTEMPTS } from '@/lib/researchCode'
import { getOrCreatePortalDraft, getLatestLivePortalCode } from '@/lib/portal/drafts'
import { createPortalSession } from '@/lib/portal/session'
import { json, openProgram, setSessionCookie } from '@/lib/portal/http'

export const runtime = 'nodejs'

/* Checks the emailed code (single use, 10 minutes, capped attempts) and signs
   the applicant in with an httpOnly session cookie. */
export async function POST(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  if (isRateLimited(getClientIp(req), 'portal-verify', 20)) return json({ error: 'Too many requests. Please try again later.' }, 429)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  const email = normalizeEmail(cleanText(body.email, 200))
  const code = cleanText(body.code, 10)
  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) return json({ error: 'Invalid code.' }, 400)

  const live = await getLatestLivePortalCode(program, email)
  if (!live) return json({ error: 'This code has expired. Request a new one.' }, 400)
  if (live.attempts >= CODE_MAX_ATTEMPTS) return json({ error: 'Too many attempts. Request a new code.' }, 429)
  await db.update(portalCodes).set({ attempts: live.attempts + 1 }).where(eq(portalCodes.id, live.id))
  if (!verifyCode(code, live.codeHash)) return json({ error: 'That code is not correct.' }, 400)
  await db.update(portalCodes).set({ consumedAt: new Date() }).where(eq(portalCodes.id, live.id))

  const draft = await getOrCreatePortalDraft(program, email)
  return setSessionCookie(json({ ok: true, submitted: draft.status === 'submitted' }), program, createPortalSession(program, email, draft.id))
}
