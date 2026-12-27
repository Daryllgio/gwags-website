import { NextRequest, NextResponse } from 'next/server'
import { asLang } from '@/lib/notificationEmail'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText } from '@/lib/validate'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts, researchApplications, submissions } from '@/lib/db/schema'
import { createSubmission, findSubmissionByIdempotencyKey } from '@/lib/db/submissions'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import { getRecommenderByDraft } from '@/lib/db/researchRecommenders'
import { syncLetterToSubmission } from '@/lib/research/letter'
import { notifyResearchTeam, confirmFellows } from '@/lib/research/notify'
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
  // A recommender must have been invited, but the letter itself may arrive
  // after submission; it is attached to the submission when it does.
  if (!recommender) {
    incomplete.push({ step: 'recommender', errors: ['A recommender must be invited before submitting.'] })
  }
  const letterIn = !!recommender && recommender.status === 'submitted' && !!recommender.blobPathname
  if (incomplete.length > 0) return NextResponse.json({ error: 'Some steps are incomplete.', incomplete }, { status: 400 })

  const info = answers.applicantInfo!
  const applicantName = `${info.firstName} ${info.lastName}`.trim()
  /* The Education step stores the current institution in education[0]; the
     applicantInfo slice never carries it. Read it from there, falling back to
     applicantInfo for any older draft that still holds it. */
  const edu0 = (answers.education ?? [])[0] ?? {}
  const university = edu0.institution ?? info.university
  const fieldOfStudy = edu0.fieldOfStudy ?? info.fieldOfStudy
  const yearOfStudy = edu0.yearOfStudy ?? info.yearOfStudy

  const documents = [
    {
      category: 'academic_transcript',
      originalFilename: answers.transcript!.originalFilename,
      blobPathname: answers.transcript!.blobPathname,
      mimeType: answers.transcript!.mimeType,
      fileSize: answers.transcript!.fileSize,
    },
    ...(letterIn ? [{
      category: 'recommendation_letter',
      originalFilename: recommender!.originalFilename as string,
      blobPathname: recommender!.blobPathname as string,
      mimeType: recommender!.mimeType as string,
      fileSize: recommender!.fileSize as number,
    }] : []),
  ]
  const siteLang = asLang(body.lang)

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
          university: university!, fieldOfStudy: fieldOfStudy!, yearOfStudy: yearOfStudy!,
          answers: { ...answers, siteLang }, eligibility: elig,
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
    .set({ status: 'submitted', submissionId: result.id, answers: { ...answers, siteLang }, updatedAt: new Date() })
    .where(eq(researchApplicationDrafts.id, draft.id))

  /* The team's copy goes out only once the application is complete, with both
     files attached, so a reviewer never has to match a loose letter to an
     application by hand. With the letter still pending nothing is sent here:
     syncLetterToSubmission sends it when the letter arrives. */
  let letterIncluded = letterIn
  if (letterIn) {
    await notifyResearchTeam(draft.id)
  } else {
    // The letter may have landed between the check above and the status change;
    // if so it is not in the submission yet. This attaches it and emails the team.
    const latest = await getRecommenderByDraft(draft.id)
    if (latest?.status === 'submitted' && latest.blobPathname) {
      await syncLetterToSubmission(draft.id)
      letterIncluded = true
    }
  }

  // Confirmation email to the applicant
  const a = answers as Record<string, Record<string, string>>
  const appFirstName = (a.applicantInfo?.firstName || '').trim()
  await confirmFellows(siteLang as 'en' | 'fr', draft.email, appFirstName, letterIncluded)

  return NextResponse.json({ ok: true, referenceId: result.referenceId, letterReceived: letterIncluded })
}
