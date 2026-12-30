import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts } from '@/lib/db/schema'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import { upsertRecommender, setRecommenderToken, getRecommenderByDraft } from '@/lib/db/researchRecommenders'
import { deleteFormFile } from '@/lib/formUploads'
import { syncRecommenderToApplication } from '@/lib/research/letter'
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
  // After submitting, the recommender can still be swapped, but only while the
  // letter has not arrived. Once it is in, the application is complete.
  if (draft.status === 'submitted') {
    const current = await getRecommenderByDraft(draft.id)
    if (!current || current.status === 'submitted') {
      return NextResponse.json({ error: 'The recommendation letter has already been received.' }, { status: 409 })
    }
  }

  const { row: recommender, previous } = await upsertRecommender(draft.id, { firstName, lastName, email })
  // A different person means the earlier person's letter (pre-submit only) is discarded.
  if (previous?.blobPathname && !recommender.blobPathname) await deleteFormFile(previous.blobPathname).catch(() => {})
  const { token, jti } = createRecommenderToken(recommender.id)
  await setRecommenderToken(recommender.id, jti)

  const info = (draft.answers as ResearchAnswers)?.applicantInfo
  const applicantName = [info?.firstName, info?.lastName].filter(Boolean).join(' ') || draft.email

  const base = process.env.SITE_URL || req.nextUrl.origin
  // The link opens in the applicant's language; the page has its own EN/FR switch.
  const link = `${base}${localizePath(`/apply/foretia-fellows/recommend?token=${encodeURIComponent(token)}`, lang)}`

  const subject = lang === 'fr'
    ? `Demande de lettre de recommandation : ${applicantName}`
    : `Letter of recommendation request: ${applicantName}`
  const bodyHtml = lang === 'fr'
    ? `<p style="margin:0 0 16px;">Bonjour ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">${escapeHtml(applicantName)} vous a désigné(e) comme référent(e) pour sa candidature au programme Foretia Fellows. Merci d’utiliser le bouton ci-dessous pour accéder à la page dédiée où vous pourrez déposer votre lettre de recommandation.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td bgcolor="#0A1128" style="background:#0A1128; border-radius:6px;"><a href="${link}" style="display:inline-block; background:#0A1128; color:#ffffff !important; text-decoration:none; font-weight:600; font-size:15px; padding:12px 22px; border-radius:6px; border:1px solid #0A1128;"><font color="#ffffff">Déposer votre lettre</font></a></td></tr></table>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0 0 20px;"><strong>Département des programmes</strong><br>Gwags Global Impact Institution</p>
       <p style="margin:0; font-size:13px; color:#6B6B6B;">Cet accès vous est réservé et ne doit pas être partagé. Les lettres envoyées par courriel ne sont pas acceptées.</p>`
    : `<p style="margin:0 0 16px;">Hello ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">${escapeHtml(applicantName)} has named you as a recommender for their Foretia Fellows Program application. Please use the button below to access the dedicated page where you can submit your letter of recommendation.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td bgcolor="#0A1128" style="background:#0A1128; border-radius:6px;"><a href="${link}" style="display:inline-block; background:#0A1128; color:#ffffff !important; text-decoration:none; font-weight:600; font-size:15px; padding:12px 22px; border-radius:6px; border:1px solid #0A1128;"><font color="#ffffff">Upload your letter</font></a></td></tr></table>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0 0 20px;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>
       <p style="margin:0; font-size:13px; color:#6B6B6B;">This access is reserved for you and should not be shared. Letters sent by email are not accepted.</p>`

  try {
    await getResendClient().emails.send({ from: getFromAddress(), to: email, subject, html: renderBrandedEmail(bodyHtml, lang === 'fr' ? 'fr' : 'en') })
  } catch (err) {
    console.error('recommender invite email failed:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Could not email the recommender. Please try again.' }, { status: 500 })
  }

  // The stored application follows the current recommender. The team is not emailed about it.
  const resent = !!previous && previous.email.toLowerCase() === email
  if (draft.status === 'submitted' && draft.submissionId && !resent) {
    await syncRecommenderToApplication(draft.submissionId, { name: `${firstName} ${lastName}`.trim(), email })
  }

  return NextResponse.json({ ok: true, firstName, lastName, email, status: recommender.status, resent })
}
