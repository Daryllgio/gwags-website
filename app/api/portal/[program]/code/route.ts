import { NextRequest } from 'next/server'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { db } from '@/lib/db/client'
import { portalCodes } from '@/lib/db/schema'
import { generateCode, hashCode, normalizeEmail, CODE_TTL_MS, CODE_RESEND_COOLDOWN_MS } from '@/lib/researchCode'
import { getOrCreatePortalDraft, getLastPortalCodeSentAt } from '@/lib/portal/drafts'
import { PROGRAM_CONFIG } from '@/lib/portal/registry'
import { json, openProgram } from '@/lib/portal/http'

export const runtime = 'nodejs'

/* Emails a 6-digit sign-in code. No account or password: owning the inbox is
   the credential. Creates the draft on first use. */
export async function POST(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  if (isRateLimited(getClientIp(req), 'portal-code', 10)) return json({ error: 'Too many requests. Please try again later.' }, 429)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  if (typeof body.honeypot === 'string' && body.honeypot.trim()) return json({ ok: true })

  const email = normalizeEmail(cleanText(body.email, 200))
  const lang = body.lang === 'fr' ? 'fr' : 'en'
  if (!isValidEmail(email)) return json({ error: lang === 'fr' ? 'Adresse e-mail invalide.' : 'Invalid email address.' }, 400)

  const last = await getLastPortalCodeSentAt(program, email)
  if (last && Date.now() - last.getTime() < CODE_RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil((CODE_RESEND_COOLDOWN_MS - (Date.now() - last.getTime())) / 1000)
    return json({ error: lang === 'fr' ? 'Un code vient d’être envoyé. Veuillez patienter.' : 'A code was just sent. Please wait a moment.', retryAfter }, 429)
  }

  await getOrCreatePortalDraft(program, email)
  const code = generateCode()
  await db.insert(portalCodes).values({ program, email, codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) })

  const name = PROGRAM_CONFIG[program].name[lang]
  const minutes = Math.round(CODE_TTL_MS / 60000)
  const subject = lang === 'fr' ? `Votre code de connexion — ${name}` : `Your sign-in code — ${name}`
  const intro = lang === 'fr' ? `Utilisez ce code pour accéder à votre ${name} :` : `Use this code to access your ${name}:`
  const note = lang === 'fr'
    ? `Ce code expire dans ${minutes} minutes. Si vous n’avez pas demandé ce code, vous pouvez ignorer ce message.`
    : `This code expires in ${minutes} minutes. If you did not request it, you can ignore this email.`
  try {
    await getResendClient().emails.send({
      from: getFromAddress(), to: email, subject,
      html: renderBrandedEmail(`<p style="margin:0 0 16px;">${escapeHtml(intro)}</p><p style="font-size:30px; font-weight:700; letter-spacing:0.18em; margin:0 0 20px; color:#0A1128;">${code}</p><p style="margin:0; font-size:13px; color:#6B6B6B;">${escapeHtml(note)}</p>`, lang === 'fr' ? 'fr' : 'en'),
    })
  } catch (err) {
    console.error(`${program} portal code email failed:`, err instanceof Error ? err.message : 'unknown')
    return json({ error: lang === 'fr' ? 'Impossible d’envoyer le code. Veuillez réessayer.' : 'Could not send the code. Please try again.' }, 500)
  }
  return json({ ok: true })
}
