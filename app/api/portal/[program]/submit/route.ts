import { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText } from '@/lib/validate'
import { db } from '@/lib/db/client'
import { submissions } from '@/lib/db/schema'
import { findSubmissionByIdempotencyKey } from '@/lib/db/submissions'
import { getPortalDraft } from '@/lib/portal/drafts'
import { PROGRAM_STEPS, isPastDeadline, validatePortalStep, type PortalAnswers } from '@/lib/portal/programs'
import { persistPortalSubmission } from '@/lib/portal/registry'
import { json, openProgram, sessionOf } from '@/lib/portal/http'

export const runtime = 'nodejs'

/* Final submit. Every step is re-validated here; the UI's step locks are not trusted. */
export async function POST(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  if (isRateLimited(getClientIp(req), 'portal-submit', 10)) return json({ error: 'Too many requests. Please try again later.' }, 429)
  const s = sessionOf(req, program)
  if (!s) return json({ error: 'Not authenticated.' }, 401)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  const idempotencyKey = cleanText(body.idempotencyKey, 200)
  if (!idempotencyKey) return json({ error: 'Missing idempotency key.' }, 400)

  const draft = await getPortalDraft(program, s.email)
  if (!draft) return json({ error: 'No application found.' }, 404)
  if (draft.status === 'submitted' && draft.submissionId) {
    const [sub] = await db.select({ referenceId: submissions.referenceId }).from(submissions).where(eq(submissions.id, draft.submissionId)).limit(1)
    return json({ ok: true, referenceId: sub?.referenceId })
  }
  const dup = await findSubmissionByIdempotencyKey(idempotencyKey)
  if (dup) return json({ ok: true, referenceId: dup.referenceId })
  if (isPastDeadline(program)) return json({ error: 'The application deadline has passed.' }, 403)

  const answers = (draft.answers ?? {}) as PortalAnswers
  const incomplete = PROGRAM_STEPS[program]
    .map(step => ({ step, errors: validatePortalStep(program, step, answers) }))
    .filter(x => x.errors.length > 0)
  if (incomplete.length > 0) return json({ error: 'Some steps are incomplete.', incomplete }, 400)

  try {
    const result = await persistPortalSubmission(program, draft, idempotencyKey, body.lang === 'fr' ? 'fr' : 'en')
    if (!result) {
      const raced = await findSubmissionByIdempotencyKey(idempotencyKey)
      return json({ ok: true, referenceId: raced?.referenceId })
    }
    return json({ ok: true, referenceId: result.referenceId })
  } catch (err) {
    console.error(`${program} portal submit failed:`, err instanceof Error ? err.message : 'unknown')
    return json({ error: 'Failed to submit application.' }, 500)
  }
}
