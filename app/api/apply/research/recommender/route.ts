import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts } from '@/lib/db/schema'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import { upsertRecommender, setRecommenderToken } from '@/lib/db/researchRecommenders'
import { createRecommenderToken } from '@/lib/researchRecommenderToken'
import type { ResearchAnswers } from '@/lib/research/steps'
import { localizePath } from '@/lib/i18n'

export const runtime = 'nodejs'

/* The applicant names their recommender. We mint a private upload link and
   email it to the recommender. Re-inviting replaces the recommender and
   invalidates any previous link. Keyed off the session cookie's email. */
export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  if (isRateLimited(getClientIp(req), 'research-recommender', 10)) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })

  const s = verifySessionToken(req.cookies.get(RESEARCH_SESSION_COOKIE)?.value)
  if (!s) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }

  const firstName = cleanText(body.firstName, 100)
  const lastName = cleanText(body.lastName, 100)
  const email = cleanText(body.email, 200).toLowerCase()
  const lang = body.lang === 'fr' ? 'fr' : 'en'
  if (!firstName || !lastName || !isValidEmail(email)) {
    return NextResponse.json({ error: 'A valid recommender name and email are required.' }, { status: 400 })
  }

  const rows = await db.select().from(researchApplicationDrafts).where(eq(researchApplicationDrafts.email, s.email)).limit(1)
  const draft = rows[0]
  if (!draft) return NextResponse.json({ error: 'No application found.' }, { status: 404 })
  if (draft.status === 'submitted') return NextResponse.json({ error: 'This application has already been submitted.' }, { status: 409 })

  const recommender = await upsertRecommender(draft.id, { firstName, lastName, email })
  const { token, jti } = createRecommenderToken(recommender.id)
  await setRecommenderToken(recommender.id, jti)

  const info = (draft.answers as ResearchAnswers)?.applicantInfo
  const applicantName = [info?.firstName, info?.lastName].filter(Boolean).join(' ') || draft.email

  const base = process.env.SITE_URL || req.nextUrl.origin
  // The link opens in the applicant's language; the page has its own EN/FR switch.
  const link = `${base}${localizePath(`/apply/research/recommend?token=${encodeURIComponent(token)}`, lang)}`

  const subject = lang === 'fr'
    ? `Demande de lettre de recommandation — ${applicantName}`
    : `Letter of recommendation request — ${applicantName}`
  const bodyHtml = lang === 'fr'
    ? `<p style="margin:0 0 16px;">Bonjour ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">${escapeHtml(applicantName)} vous a désigné(e) comme référent(e) pour sa candidature au programme de recherche Gwags. Merci de téléverser votre lettre (PDF ou Word) via le lien privé ci-dessous :</p>
       <p style="margin:0 0 20px;"><a href="${link}" style="color:#0A1128; font-weight:600;">Téléverser la lettre de recommandation</a></p>
       <p style="margin:0; font-size:13px; color:#6B6B6B;">Ce lien vous est personnel. Les lettres envoyées par courriel ne sont pas acceptées.</p>`
    : `<p style="margin:0 0 16px;">Hello ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">${escapeHtml(applicantName)} has named you as a recommender for their Gwags Research Program application. Please upload your letter (PDF or Word) using the private link below:</p>
       <p style="margin:0 0 20px;"><a href="${link}" style="color:#0A1128; font-weight:600;">Upload your recommendation letter</a></p>
       <p style="margin:0; font-size:13px; color:#6B6B6B;">This link is personal to you. Letters sent by email are not accepted.</p>`

  try {
    await getResendClient().emails.send({ from: getFromAddress(), to: email, subject, html: renderBrandedEmail(bodyHtml) })
  } catch (err) {
    console.error('recommender invite email failed:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Could not email the recommender. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, firstName, lastName, email, status: 'pending' })
}
