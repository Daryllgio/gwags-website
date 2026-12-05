import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationCodes } from '@/lib/db/schema'
import { getOrCreateDraft, getLatestLiveCode } from '@/lib/db/researchDrafts'
import { verifyCode, normalizeEmail, CODE_MAX_ATTEMPTS } from '@/lib/researchCode'
import { createSessionToken, RESEARCH_SESSION_COOKIE, RESEARCH_SESSION_MAX_AGE } from '@/lib/researchSession'

export const runtime = 'nodejs'

/* Step 2 of access: the applicant submits the 6-digit code. On success we mint
   a session token (email + draft id) into an httpOnly cookie. Codes are
   single-use, short-lived, and attempt-capped. */
export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) {
    return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  }
  if (isRateLimited(getClientIp(req), 'research-verify', 20)) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const email = normalizeEmail(cleanText(body.email, 200))
  const code = cleanText(body.code, 10)
  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: 'Invalid code.' }, { status: 400 })
  }

  const live = await getLatestLiveCode(email)
  if (!live) {
    return NextResponse.json({ error: 'This code has expired. Request a new one.' }, { status: 400 })
  }
  if (live.attempts >= CODE_MAX_ATTEMPTS) {
    return NextResponse.json({ error: 'Too many attempts. Request a new code.' }, { status: 429 })
  }

  // Count the attempt before checking, so a correct guess after many wrong ones
  // can't bypass the cap via a race.
  await db.update(researchApplicationCodes)
    .set({ attempts: live.attempts + 1 })
    .where(eq(researchApplicationCodes.id, live.id))

  if (!verifyCode(code, live.codeHash)) {
    return NextResponse.json({ error: 'That code is not correct.' }, { status: 400 })
  }

  // Single use: mark consumed.
  await db.update(researchApplicationCodes)
    .set({ consumedAt: new Date() })
    .where(eq(researchApplicationCodes.id, live.id))

  const draft = await getOrCreateDraft(email)
  const token = createSessionToken(email, draft.id)

  const res = NextResponse.json({ ok: true, submitted: draft.status === 'submitted' })
  res.cookies.set(RESEARCH_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development',
    sameSite: 'lax',
    path: '/',
    maxAge: RESEARCH_SESSION_MAX_AGE,
  })
  return res
}
