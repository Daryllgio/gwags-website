import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { uploadFormFile, deleteFormFile } from '@/lib/formUploads'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts } from '@/lib/db/schema'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import type { ResearchAnswers } from '@/lib/research/steps'

export const runtime = 'nodejs'

/* Applicant document upload (currently the unofficial transcript). Uploaded
   mid-draft so it survives leaving and returning; the Blob pathname is stored
   in the draft's answers JSON, and the actual submission_documents row is only
   created at final submit. Replacing a file deletes the previous one. */
export async function POST(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  if (isRateLimited(getClientIp(req), 'research-upload', 20)) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })

  const s = verifySessionToken(req.cookies.get(RESEARCH_SESSION_COOKIE)?.value)
  if (!s) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })

  const form = await req.formData()
  const field = typeof form.get('field') === 'string' ? (form.get('field') as string) : 'transcript'
  if (field !== 'transcript') return NextResponse.json({ error: 'Unknown upload field.' }, { status: 400 })

  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Please choose a file.' }, { status: 400 })

  const rows = await db.select().from(researchApplicationDrafts).where(eq(researchApplicationDrafts.email, s.email)).limit(1)
  const draft = rows[0]
  if (!draft) return NextResponse.json({ error: 'No application found.' }, { status: 404 })
  if (draft.status === 'submitted') return NextResponse.json({ error: 'This application has already been submitted.' }, { status: 409 })

  const upload = await uploadFormFile('research-application', file)
  if (!upload.ok) {
    const status = upload.code === 'storage_failure' ? 500 : 400
    return NextResponse.json({ error: upload.message, code: upload.code }, { status })
  }

  const answers = (draft.answers ?? {}) as ResearchAnswers
  if (answers.transcript?.blobPathname) await deleteFormFile(answers.transcript.blobPathname).catch(() => {})

  const nextAnswers: ResearchAnswers = {
    ...answers,
    transcript: { blobPathname: upload.pathname, originalFilename: file.name, mimeType: file.type, fileSize: file.size },
  }
  await db.update(researchApplicationDrafts).set({ answers: nextAnswers, updatedAt: new Date() }).where(eq(researchApplicationDrafts.id, draft.id))

  return NextResponse.json({ ok: true, originalFilename: file.name })
}
