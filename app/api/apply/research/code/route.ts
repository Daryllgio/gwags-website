import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationCodes } from '@/lib/db/schema'
import { getOrCreateDraft, getLastCodeSentAt } from '@/lib/db/researchDrafts'
import { generateCode, hashCode, normalizeEmail, CODE_TTL_MS, CODE_RESEND_COOLDOWN_MS } from '@/lib/researchCode'

export const runtime = 'nodejs'

/* Step 1 of access: the applicant gives their email; we create (or find) their
   draft and email them a 6-digit code. No account, no password — inbox
   ownership is the credential. Defense in depth: checks the open/closed flag
   itself, never trusting middleware alone (same stance as the Scholars route). */
export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) {
    return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  }
  if (isRateLimited(getClientIp(req), 'research-code', 10)) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // Honeypot — a filled hidden field means a bot; accept silently, do nothing.
  if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
    return NextResponse.json({ ok: true })
  }

  const email = normalizeEmail(cleanText(body.email, 200))
  const lang = body.lang === 'fr' ? 'fr' : 'en'
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: 'Invalid email address.' }, { status: 400 })
  }

  // Resend cooldown — avoids inbox spam and code churn.
  const lastSent = await getLastCodeSentAt(email)
  if (lastSent && Date.now() - lastSent.getTime() < CODE_RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil((CODE_RESEND_COOLDOWN_MS - (Date.now() - lastSent.getTime())) / 1000)
    return NextResponse.json({ error: 'A code was just sent. Please wait a moment.', retryAfter }, { status: 429 })
  }

  // Ensure a draft exists so verify has something to attach the session to.
  await getOrCreateDraft(email)

  const code = generateCode()
  await db.insert(researchApplicationCodes).values({
    email,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  })

  const minutes = Math.round(CODE_TTL_MS / 60000)
  const subject = lang === 'fr'
    ? 'Votre code de connexion — candidature au programme Foretia Fellows'
    : 'Your sign-in code — Foretia Fellows Program application'
  const intro = lang === 'fr'
    ? 'Utilisez ce code pour accéder à votre candidature au programme Foretia Fellows :'
    : 'Use this code to access your Foretia Fellows Program application:'
  const note = lang === 'fr'
    ? `Ce code expire dans ${minutes} minutes. Si vous n’avez pas demandé ce code, vous pouvez ignorer ce message.`
    : `This code expires in ${minutes} minutes. If you did not request it, you can ignore this email.`

  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(intro)}</p>
    <p style="font-size:30px; font-weight:700; letter-spacing:0.18em; margin:0 0 20px; color:#0A1128;">${code}</p>
    <p style="margin:0; font-size:13px; color:#6B6B6B;">${escapeHtml(note)}</p>
  `
  try {
    await getResendClient().emails.send({
      from: getFromAddress(),
      to: email,
      subject,
      html: renderBrandedEmail(bodyHtml, lang === 'fr' ? 'fr' : 'en'),
    })
  } catch (err) {
    console.error('research code email failed:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
