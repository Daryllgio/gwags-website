import { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { portalDrafts, submissions } from '@/lib/db/schema'
import { getPortalDraft } from '@/lib/portal/drafts'
import { GATE_STEP, PROGRAM_STEPS, STEP_KEYS, validatePortalStep, type PortalAnswers } from '@/lib/portal/programs'
import { json, openProgram, sessionOf } from '@/lib/portal/http'

export const runtime = 'nodejs'

const MAX_STEP_BYTES = 100_000

/* Uploaded files are reported by name only; storage paths never reach the browser. */
function publicAnswers(a: PortalAnswers) {
  const files = Object.fromEntries(Object.entries(a.files ?? {}).map(([k, v]) => [k, v ? { originalFilename: v.originalFilename } : undefined]))
  return { ...a, files }
}

export async function GET(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  const s = sessionOf(req, program)
  if (!s) return json({ error: 'Not authenticated.' }, 401)
  const draft = await getPortalDraft(program, s.email)
  if (!draft) return json({ error: 'No application found.' }, 404)
  let referenceId: string | undefined
  if (draft.submissionId) {
    const [sub] = await db.select({ referenceId: submissions.referenceId }).from(submissions).where(eq(submissions.id, draft.submissionId)).limit(1)
    referenceId = sub?.referenceId
  }
  return json({ email: draft.email, answers: publicAnswers(draft.answers as PortalAnswers), currentStep: draft.currentStep, status: draft.status, referenceId })
}

/* Saves one step. Save Draft stores whatever is there; Save and Continue
   also needs the step to pass validation before the next step unlocks. The
   server decides what is unlocked, never the browser. */
export async function PATCH(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  const s = sessionOf(req, program)
  if (!s) return json({ error: 'Not authenticated.' }, 401)

  let body: { step?: unknown; data?: unknown; advance?: unknown }
  try { body = await req.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  const steps = PROGRAM_STEPS[program]
  const step = typeof body.step === 'string' ? body.step : ''
  const idx = steps.indexOf(step)
  if (idx < 0) return json({ error: 'Unknown step.' }, 400)
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return json({ error: 'Invalid request.' }, 400)
  if (JSON.stringify(body.data).length > MAX_STEP_BYTES) return json({ error: 'This page is too large to save.' }, 413)

  const draft = await getPortalDraft(program, s.email)
  if (!draft) return json({ error: 'No application found.' }, 404)
  if (draft.status === 'submitted') return json({ error: 'This application has already been submitted.' }, 409)
  if (idx > draft.currentStep) return json({ error: 'This step is locked. Complete the earlier steps first.' }, 403)

  const answers = { ...(draft.answers as PortalAnswers), [STEP_KEYS[program][step]]: body.data } as PortalAnswers
  const errors = validatePortalStep(program, step, answers, { deferTranscript: true })
  const ok = errors.length === 0

  let currentStep = draft.currentStep
  if (GATE_STEP[program] === step) currentStep = ok ? Math.max(currentStep, idx + 1) : 0
  else if (body.advance === true && ok) currentStep = Math.max(currentStep, idx + 1)

  await db.update(portalDrafts).set({ answers, currentStep, updatedAt: new Date() }).where(eq(portalDrafts.id, draft.id))
  return json({ ok, errors, currentStep })
}
