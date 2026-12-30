import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { uploadFormFile, deleteFormFile } from '@/lib/formUploads'
import { verifyRecommenderToken } from '@/lib/researchRecommenderToken'
import { getRecommenderById, markRecommenderSubmitted } from '@/lib/db/researchRecommenders'
import { syncLetterToSubmission, confirmRecommender } from '@/lib/research/letter'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts } from '@/lib/db/schema'
import type { ResearchAnswers } from '@/lib/research/steps'

export const runtime = 'nodejs'

/* Recommender-facing, no account. GET shows who the link belongs to and whether
   a letter is already in; POST accepts the upload. The emailed link's token is
   the only credential, and its jti must still match the recommender row (a
   re-invite invalidates older links). */
export async function GET(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'This link is not active.' }, { status: 403 })
  const verified = verifyRecommenderToken(req.nextUrl.searchParams.get('token'))
  if (!verified) return NextResponse.json({ error: 'This link is invalid or has expired.' }, { status: 400 })
  const rec = await getRecommenderById(verified.recommenderId)
  if (!rec || rec.tokenJti !== verified.jti) return NextResponse.json({ error: 'This link is no longer valid.' }, { status: 400 })
  // The applicant's name, so the recommender knows whose letter this is.
  const [draft] = await db.select({ answers: researchApplicationDrafts.answers }).from(researchApplicationDrafts).where(eq(researchApplicationDrafts.id, rec.draftId)).limit(1)
  const ai = ((draft?.answers ?? {}) as ResearchAnswers).applicantInfo ?? {}
  const applicantName = [ai.firstName, ai.lastName].filter(Boolean).join(' ')
  return NextResponse.json({ ok: true, firstName: rec.firstName, lastName: rec.lastName, status: rec.status, applicantName })
}

export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'This link is not active.' }, { status: 403 })
  if (isRateLimited(getClientIp(req), 'research-recommend', 10)) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })

  const form = await req.formData()
  const token = typeof form.get('token') === 'string' ? (form.get('token') as string) : ''
  const verified = verifyRecommenderToken(token)
  if (!verified) return NextResponse.json({ error: 'This link is invalid or has expired.' }, { status: 400 })

  const rec = await getRecommenderById(verified.recommenderId)
  if (!rec || rec.tokenJti !== verified.jti) return NextResponse.json({ error: 'This link is no longer valid.' }, { status: 400 })

  const file = form.get('letter')
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Please choose a file to upload.' }, { status: 400 })
  }

  const upload = await uploadFormFile('research-recommendation', file)
  if (!upload.ok) {
    const status = upload.code === 'storage_failure' ? 500 : 400
    return NextResponse.json({ error: upload.message, code: upload.code }, { status })
  }

  // Replace a previously uploaded letter if the recommender re-submits.
  if (rec.blobPathname) await deleteFormFile(rec.blobPathname).catch(() => {})

  await markRecommenderSubmitted(rec.id, {
    blobPathname: upload.pathname,
    originalFilename: file.name,
    mimeType: file.type,
    fileSize: file.size,
  })

  // If the applicant has already submitted, attach the letter to their
  // submission and tell the team and the applicant.
  await syncLetterToSubmission(rec.draftId)
  await confirmRecommender(rec.draftId, form.get('lang') === 'fr' ? 'fr' : 'en', rec.email, rec.firstName)

  return NextResponse.json({ ok: true })
}
