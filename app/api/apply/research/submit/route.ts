import { NextRequest, NextResponse } from 'next/server'
import { attachmentsFor } from '@/lib/mailAttachments'
import { asLang } from '@/lib/notificationEmail'
import { eq } from 'drizzle-orm'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { getProgramsEmail } from '@/lib/emailRouting'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts, researchApplications, submissions } from '@/lib/db/schema'
import { createSubmission, findSubmissionByIdempotencyKey } from '@/lib/db/submissions'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import { getRecommenderByDraft } from '@/lib/db/researchRecommenders'
import {
  RESEARCH_STEPS, validateStep, isEligible,
  type ResearchAnswers, type EligibilityData, type ResearchStep,
} from '@/lib/research/steps'

export const runtime = 'nodejs'

const CONTENT_STEPS: ResearchStep[] = RESEARCH_STEPS.filter(s => s !== 'eligibility' && s !== 'recommender')

export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  if (isRateLimited(getClientIp(req), 'research-submit', 10)) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })

  const s = verifySessionToken(req.cookies.get(RESEARCH_SESSION_COOKIE)?.value)
  if (!s) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const idempotencyKey = cleanText(body.idempotencyKey, 200)
  if (!idempotencyKey) return NextResponse.json({ error: 'Missing idempotency key.' }, { status: 400 })

  const rows = await db.select().from(researchApplicationDrafts).where(eq(researchApplicationDrafts.email, s.email)).limit(1)
  const draft = rows[0]
  if (!draft) return NextResponse.json({ error: 'No application found.' }, { status: 404 })

  // Already submitted — idempotent success.
  if (draft.status === 'submitted' && draft.submissionId) {
    const sub = await db.select({ referenceId: submissions.referenceId }).from(submissions).where(eq(submissions.id, draft.submissionId)).limit(1)
    return NextResponse.json({ ok: true, referenceId: sub[0]?.referenceId })
  }
  const dup = await findSubmissionByIdempotencyKey(idempotencyKey)
  if (dup) return NextResponse.json({ ok: true, referenceId: dup.referenceId })

  const answers = (draft.answers ?? {}) as ResearchAnswers
  const elig = (draft.eligibility ?? {}) as EligibilityData

  // Re-validate everything server-side; the UI's gating is not trusted.
  if (!isEligible(elig)) return NextResponse.json({ error: 'Eligibility is not confirmed.', step: 'eligibility' }, { status: 400 })
  const incomplete: { step: string; errors: string[] }[] = []
  for (const step of CONTENT_STEPS) {
    const v = validateStep(step, answers, elig)
    if (!v.ok) incomplete.push({ step, errors: v.errors })
  }
  const recommender = await getRecommenderByDraft(draft.id)
  if (!recommender || recommender.status !== 'submitted' || !recommender.blobPathname) {
    incomplete.push({ step: 'recommender', errors: ['The recommendation letter has not been submitted yet.'] })
  }
  if (incomplete.length > 0) return NextResponse.json({ error: 'Some steps are incomplete.', incomplete }, { status: 400 })

  const info = answers.applicantInfo!
  const applicantName = `${info.firstName} ${info.lastName}`.trim()

  const documents = [
    {
      category: 'academic_transcript',
      originalFilename: answers.transcript!.originalFilename,
      blobPathname: answers.transcript!.blobPathname,
      mimeType: answers.transcript!.mimeType,
      fileSize: answers.transcript!.fileSize,
    },
    {
      category: 'recommendation_letter',
      originalFilename: recommender!.originalFilename as string,
      blobPathname: recommender!.blobPathname as string,
      mimeType: recommender!.mimeType as string,
      fileSize: recommender!.fileSize as number,
    },
  ]

  let result
  try {
    result = await createSubmission({
      formType: 'research_application',
      idempotencyKey,
      applicantName,
      applicantEmail: draft.email,
      documents,
      insertFormRow: async (tx, submissionId) => {
        await tx.insert(researchApplications).values({
          submissionId,
          firstName: info.firstName!, lastName: info.lastName!,
          phone: info.phone!, email: draft.email,
          university: info.university!, fieldOfStudy: info.fieldOfStudy!, yearOfStudy: info.yearOfStudy!,
          answers, eligibility: elig,
          recommenderName: `${recommender!.firstName} ${recommender!.lastName}`.trim(),
          recommenderEmail: recommender!.email,
        })
      },
    })
  } catch (dbErr) {
    console.error('Research application DB persistence error:', dbErr instanceof Error ? dbErr.message : 'unknown')
    return NextResponse.json({ error: 'Failed to submit application.' }, { status: 500 })
  }

  if (!result) {
    const again = await findSubmissionByIdempotencyKey(idempotencyKey)
    return NextResponse.json({ ok: true, referenceId: again?.referenceId })
  }

  await db.update(researchApplicationDrafts)
    .set({ status: 'submitted', submissionId: result.id, updatedAt: new Date() })
    .where(eq(researchApplicationDrafts.id, draft.id))

  // Internal notification (DB is the system of record; email is just a ping).
  try {
    // In the language the application was filled in.
    const lang = asLang(body.lang)
    const fr = lang === 'fr'
    const sep = fr ? ' : ' : ': ' // French puts a space before the colon
    const html = renderBrandedEmail(`
      <p style="margin:0 0 12px;"><strong>${fr ? 'Nouvelle candidature au programme de recherche' : 'New research application'}</strong></p>
      <p style="margin:0 0 6px;">${fr ? 'Référence' : 'Reference'}${sep}${escapeHtml(result.referenceId)}</p>
      <p style="margin:0 0 6px;">${fr ? 'Candidat(e)' : 'Applicant'}${sep}${escapeHtml(applicantName)} (${escapeHtml(draft.email)})</p>
      <p style="margin:0;">${fr ? 'Université' : 'University'}${sep}${escapeHtml(info.university || '')}</p>
    `)
    await getResendClient().emails.send({
      from: getFromAddress(),
      to: getProgramsEmail(),
      subject: `${fr ? 'Nouvelle candidature recherche' : 'New research application'} — ${applicantName}`,
      html,
      // Transcript and recommendation letter, so reviewers don't need Vercel access.
      attachments: await attachmentsFor(documents),
    })
  } catch (err) {
    // Never fail the submission because the notification email failed.
    console.error('research application notify failed:', err instanceof Error ? err.message : 'unknown')
  }

  return NextResponse.json({ ok: true, referenceId: result.referenceId })
}
