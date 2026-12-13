import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { isResearchApplicationOpen } from '@/lib/featureFlags'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts, researchRecommenders } from '@/lib/db/schema'
import { verifySessionToken, RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'
import {
  RESEARCH_STEPS, stepIndex, validateStep, isEligible,
  type ResearchStep, type ResearchAnswers, type EligibilityData,
} from '@/lib/research/steps'

export const runtime = 'nodejs'

function session(req: NextRequest) {
  return verifySessionToken(req.cookies.get(RESEARCH_SESSION_COOKIE)?.value)
}

async function loadDraft(email: string) {
  const rows = await db.select().from(researchApplicationDrafts)
    .where(eq(researchApplicationDrafts.email, email)).limit(1)
  return rows[0] ?? null
}

async function recommenderState(draftId: string) {
  const rows = await db.select().from(researchRecommenders)
    .where(eq(researchRecommenders.draftId, draftId)).limit(1)
  const r = rows[0]
  if (!r) return { status: 'none' as const }
  return { status: r.status, firstName: r.firstName, lastName: r.lastName, email: r.email }
}

/* Returns the applicant's own draft (keyed off the session cookie's email,
   never a client-supplied value). */
export async function GET(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  const s = session(req)
  if (!s) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })

  const draft = await loadDraft(s.email)
  if (!draft) return NextResponse.json({ error: 'No application found.' }, { status: 404 })

  return NextResponse.json({
    email: draft.email,
    answers: draft.answers,
    eligibility: draft.eligibility,
    currentStep: draft.currentStep,
    eligibilityPassed: draft.eligibilityPassed,
    status: draft.status,
    recommender: await recommenderState(draft.id),
  })
}

/* Saves one step. Server-authoritative gating:
   - a submitted draft is locked;
   - you may only write a step that is already unlocked (index <= currentStep);
   - eligibility sets eligibilityPassed and, when all "yes", unlocks step 1;
   - any other step, when it validates and advance is requested, unlocks the next. */
export async function PATCH(req: NextRequest) {
  if (!isResearchApplicationOpen()) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  const s = session(req)
  if (!s) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })

  let body: { step?: string; data?: unknown; advance?: boolean }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }

  const step = body.step as ResearchStep
  if (!RESEARCH_STEPS.includes(step)) return NextResponse.json({ error: 'Unknown step.' }, { status: 400 })

  const draft = await loadDraft(s.email)
  if (!draft) return NextResponse.json({ error: 'No application found.' }, { status: 404 })
  if (draft.status === 'submitted') return NextResponse.json({ error: 'This application has already been submitted.' }, { status: 409 })

  const idx = stepIndex(step)
  if (idx > draft.currentStep) {
    return NextResponse.json({ error: 'This step is locked. Complete the earlier steps first.' }, { status: 403 })
  }

  const prevAnswers = (draft.answers ?? {}) as ResearchAnswers
  const prevElig = (draft.eligibility ?? {}) as EligibilityData

  let nextAnswers = prevAnswers
  let nextElig = prevElig

  if (step === 'eligibility') {
    nextElig = { ...prevElig, ...(body.data as EligibilityData) }
  } else {
    nextAnswers = { ...prevAnswers, ...(body.data as ResearchAnswers) }
  }

  const passed = isEligible(nextElig)
  const validation = validateStep(step, nextAnswers, nextElig, { deferTranscript: true })

  // Compute the new frontier.
  let currentStep = draft.currentStep
  if (step === 'eligibility') {
    // Eligibility stays the gate: pass unlocks step 1; failing it re-locks.
    currentStep = passed && validation.ok ? Math.max(currentStep, 1) : 0
  } else if (body.advance && validation.ok) {
    currentStep = Math.max(currentStep, idx + 1)
  }

  await db.update(researchApplicationDrafts).set({
    answers: nextAnswers,
    eligibility: nextElig,
    eligibilityPassed: passed,
    currentStep,
    updatedAt: new Date(),
  }).where(eq(researchApplicationDrafts.id, draft.id))

  return NextResponse.json({
    ok: validation.ok,
    errors: validation.errors,
    eligible: step === 'eligibility' ? passed : undefined,
    currentStep,
  })
}
