/* Shared contract for the Research application's steps, used by BOTH the client
   (to render + pre-validate) and the server (the authoritative check in the
   draft/submit routes). No Node-only APIs here so it can import on either side.

   Step order is fixed and gates linearly: Eligibility must pass before any
   other step unlocks, and each step unlocks the next only when it validates. */

import { accommodationErrors, type AccommodationAnswers } from '@/lib/portal/accommodation'

export const RESEARCH_STEPS = [
  'eligibility',
  'applicantInfo',
  'education',
  'statements',
  'recommender',
] as const
export type ResearchStep = (typeof RESEARCH_STEPS)[number]

export function stepIndex(step: ResearchStep): number {
  return RESEARCH_STEPS.indexOf(step)
}

/* ── Eligibility ── every condition must be answered "yes" to proceed. The
   wording lives in translations; these keys are the stable contract. */
export const ELIGIBILITY_CONDITIONS = [
  'enrolled',        // currently enrolled undergrad at a university in Cameroon
  'goodStanding',    // good academic standing
  'age18',           // at least 18 by the program start
  'language',        // proficient in English or French
  'fullTime',        // can commit full-time for the eight weeks
  'noClasses',       // not enrolled in classes during the program
  'noEmployment',    // no other employment during the program
  'activities',      // agree to mentorship, training, and the symposium
] as const
export type EligibilityCondition = (typeof ELIGIBILITY_CONDITIONS)[number]

export const STATEMENT_LIMITS = {
  interest: 500,
  learn: 300,
  collaborate: 250,
  future: 250,
} as const
export type StatementKey = keyof typeof STATEMENT_LIMITS

export function countWords(text: string): number {
  const t = (text || '').trim()
  if (!t) return 0
  return t.split(/\s+/).length
}

export interface EligibilityData {
  conditions?: Partial<Record<EligibilityCondition, 'yes' | 'no'>>
  gradDate?: string
  referral?: string
  referrals?: string[]
  referralOther?: string
}

export interface ApplicantInfo extends AccommodationAnswers {
  firstName?: string
  lastName?: string
  phone?: string
  preferredLanguage?: string
  university?: string
  fieldOfStudy?: string
  yearOfStudy?: string
  city?: string
  region?: string
}

export interface EducationRecord {
  institution?: string
  degree?: string
  fieldOfStudy?: string
  yearOfStudy?: string
  startDate?: string
  endDate?: string
  city?: string
  region?: string
  current?: boolean
}

export interface ExperienceRecord {
  organization?: string
  role?: string
  startDate?: string
  endDate?: string
  description?: string
}

export interface StatementsData {
  interest?: string
  learn?: string
  collaborate?: string
  future?: string
}

export interface UploadedDoc {
  blobPathname: string
  originalFilename: string
  mimeType: string
  fileSize: number
}

export interface ResearchAnswers {
  applicantInfo?: ApplicantInfo
  education?: EducationRecord[]
  experience?: ExperienceRecord[]
  statements?: StatementsData
  /** Unofficial transcript, uploaded during the Education step and stored in
   * Blob; only the metadata lives here in the draft JSON. */
  transcript?: UploadedDoc
  /** The applicant accepts serving as a Gwags Ambassador (required, saved with Statements). */
  ambassadorAccepted?: boolean
  /** Site language the applicant used at submit; later emails to them use it. */
  siteLang?: 'en' | 'fr'
}

/** True only if every eligibility condition is explicitly "yes". */
export function isEligible(elig: EligibilityData | undefined): boolean {
  const c = elig?.conditions ?? {}
  return ELIGIBILITY_CONDITIONS.every(k => c[k] === 'yes')
}

export type StepValidation = { ok: boolean; errors: string[] }

/** Server-authoritative per-step completeness check. Presence-level, plus the
 * essay word limits. Mirrors what the client enforces, but is the real gate. */
export function validateStep(step: ResearchStep, answers: ResearchAnswers, elig: EligibilityData, opts: { deferTranscript?: boolean } = {}): StepValidation {
  const errors: string[] = []
  const nonEmpty = (v: unknown) => typeof v === 'string' && v.trim().length > 0

  if (step === 'eligibility') {
    const conds = elig.conditions ?? {}
    for (const k of ELIGIBILITY_CONDITIONS) if (conds[k] !== 'yes' && conds[k] !== 'no') errors.push(`cond_${k}`)
    if (ELIGIBILITY_CONDITIONS.some(k => conds[k] === 'no')) errors.push('All eligibility conditions must be confirmed.')
    const refs = Array.isArray(elig.referrals) ? elig.referrals : []
    if (refs.length === 0) errors.push('Referral source is required.')
    else if (refs.includes('Other') && !nonEmpty(elig.referralOther)) errors.push('Referral details are required.')
  }

  if (step === 'applicantInfo') {
    const a = answers.applicantInfo ?? {}
    for (const [k, label] of [
      ['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'], ['preferredLanguage', 'Preferred language'],
    ] as const) {
      if (!nonEmpty(a[k])) errors.push(`${label} is required.`)
    }
    errors.push(...accommodationErrors(a))
  }

  if (step === 'education') {
    const recs = answers.education ?? []
    const current = recs[0] ?? {}
    if (!nonEmpty(current.institution)) errors.push('University name is required.')
    if (!nonEmpty(current.fieldOfStudy)) errors.push('Field of study is required.')
    if (!nonEmpty(current.yearOfStudy)) errors.push('Year of study is required.')
    if (!nonEmpty(current.city)) errors.push('City is required.')
    if (!nonEmpty(current.region)) errors.push('Region is required.')
    if (!current || !nonEmpty(current.startDate)) errors.push('Start date is required.')
    if (!current || !nonEmpty(current.endDate)) errors.push('Expected graduation date is required.')
    // Prior records (1+): all fields required since the applicant chose to add them.
    recs.slice(1).forEach((r, i) => {
      const n = i + 1
      if (!nonEmpty(r.institution)) errors.push(`prior_${n}_institution`)
      if (!nonEmpty(r.fieldOfStudy)) errors.push(`prior_${n}_field`)
      if (!nonEmpty(r.startDate)) errors.push(`prior_${n}_start`)
      if (!nonEmpty(r.endDate)) errors.push(`prior_${n}_end`)
      if (!nonEmpty(r.city)) errors.push(`prior_${n}_city`)
      if (!nonEmpty(r.region)) errors.push(`prior_${n}_region`)
    })
    // The transcript stays required, but an applicant who does not have it yet
    // may pass this step and upload it before submitting; submit still blocks.
    if (!opts.deferTranscript && (!answers.transcript || !answers.transcript.blobPathname)) errors.push('An unofficial transcript upload is required.')
  }



  if (step === 'statements') {
    const s = answers.statements ?? {}
    for (const key of Object.keys(STATEMENT_LIMITS) as StatementKey[]) {
      const val = s[key] ?? ''
      if (!nonEmpty(val)) { errors.push(`The "${key}" statement is required.`); continue }
      if (countWords(val) > STATEMENT_LIMITS[key]) errors.push(`The "${key}" statement exceeds ${STATEMENT_LIMITS[key]} words.`)
    }
    if (answers.ambassadorAccepted !== true) errors.push('ambassador_required')
  }

  // recommender completeness (invited + letter received) is checked in its own
  // route and at submit, not here.
  return { ok: errors.length === 0, errors }
}
