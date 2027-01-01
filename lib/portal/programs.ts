/* Step definitions and validation for the Scholars and Network portals.
   Client-safe (no server imports): the page uses it to label steps, and the
   API uses the same functions as the authority on whether a step is complete. */

import { accommodationErrors, type AccommodationAnswers } from './accommodation'

export const PORTAL_PROGRAMS = ['scholars', 'network'] as const
export type PortalProgram = (typeof PORTAL_PROGRAMS)[number]
export const isPortalProgram = (x: unknown): x is PortalProgram => typeof x === 'string' && (PORTAL_PROGRAMS as readonly string[]).includes(x)
/* Last moment a submission is accepted, per program. Cameroon time is UTC+1
   all year (no daylight saving). Programs not listed have no deadline. */
export const SUBMISSION_DEADLINES: Partial<Record<PortalProgram, string>> = {
  scholars: '2027-03-31T23:59:59+01:00',
}
export const isPastDeadline = (program: PortalProgram, now = Date.now()) => {
  const d = SUBMISSION_DEADLINES[program]
  return d ? now > new Date(d).getTime() : false
}

export type UploadedDoc = { blobPathname: string; originalFilename: string; mimeType: string; fileSize: number }
export type YesNo = 'yes' | 'no'

/* ── Scholars ── */
export const SCHOLARS_CONDITIONS = ['citizen', 'enrolled', 'goodStanding'] as const
export type ScholarsCondition = (typeof SCHOLARS_CONDITIONS)[number]
/* Type of program the applicant is enrolled in. Master's, doctoral and "other"
   are not eligible; long-cycle programs are eligible in years 1 to 3 only. */
export const SCHOLARS_PROGRAM_TYPES = ['bachelor', 'hnd', 'longCycle', 'masters', 'doctoral', 'other'] as const
export type ScholarsProgramType = (typeof SCHOLARS_PROGRAM_TYPES)[number]
export const LONG_CYCLE_YEARS = ['1', '2', '3', '4plus'] as const
type ScholarsEligibility = { conditions?: Partial<Record<ScholarsCondition, YesNo>>; programType?: string; longCycleYear?: string }
/** The answers that make an applicant ineligible (empty when none do). */
export function scholarsIneligible(el: ScholarsEligibility = {}): string[] {
  const out: string[] = SCHOLARS_CONDITIONS.filter(k => el.conditions?.[k] === 'no')
  if (el.programType === 'masters' || el.programType === 'doctoral') out.push('programType')
  if (el.programType === 'other') out.push('other')
  if (el.programType === 'longCycle' && el.longCycleYear === '4plus') out.push('longCycleYear')
  return out
}
export const SCHOLARS_RESPONSE_LIMIT = 500

export interface ScholarsAnswers {
  eligibility?: { conditions?: Partial<Record<ScholarsCondition, YesNo>>; programType?: string; longCycleYear?: string; referrals?: string[]; referralOther?: string }
  applicantInfo?: { firstName?: string; lastName?: string; phone?: string } & AccommodationAnswers
  education?: { university?: string; fieldOfStudy?: string; yearOfStudy?: string; startDate?: string; endDate?: string; region?: string; city?: string }
  writtenResponse?: { text?: string; ambassadorInterest?: boolean }
  files?: { transcript?: UploadedDoc }
}

/* ── Network ── */
export const NETWORK_LIMITS = { q1: 300, q2: 200, q3: 300 } as const
export type SocialRow = { platform: string; url: string }

export interface NetworkAnswers {
  organization?: {
    orgName?: string; yearEstablished?: string; country?: string; region?: string; city?: string; teamSize?: string
    sectors?: string[]; sectorOther?: string; legalStatus?: '' | YesNo
    orgEmail?: string; orgPhoneCountry?: string; orgPhone?: string; website?: string; socialMedia?: SocialRow[]
  }
  contact?: { firstName?: string; lastName?: string; role?: string; phoneCountry?: string; phone?: string }
  about?: { q1?: string; q2?: string; q3?: string; referrals?: string[]; referralOther?: string }
  files?: { legalDoc?: UploadedDoc }
}

export type PortalAnswers = ScholarsAnswers & NetworkAnswers

/* Steps before Review and Submit. The review step is always last. */
export const PROGRAM_STEPS: Record<PortalProgram, readonly string[]> = {
  scholars: ['eligibility', 'applicantInfo', 'education', 'writtenResponse'],
  network: ['organization', 'contact', 'about'],
}
/* The step that gates everything after it (failing it re-locks later steps). */
export const GATE_STEP: Record<PortalProgram, string | null> = { scholars: 'eligibility', network: null }
export const UPLOAD_FIELDS: Record<PortalProgram, readonly string[]> = { scholars: ['transcript'], network: ['legalDoc'] }
/* Which part of the answers each step writes. */
export const STEP_KEYS: Record<PortalProgram, Record<string, keyof PortalAnswers>> = {
  scholars: { eligibility: 'eligibility', applicantInfo: 'applicantInfo', education: 'education', writtenResponse: 'writtenResponse' },
  network: { organization: 'organization', contact: 'contact', about: 'about' },
}

export type FieldError = { field: string; kind: 'required' | 'invalid' | 'limit' | 'ineligible' }

const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0
export const countWords = (v?: string) => (v ?? '').trim().split(/\s+/).filter(Boolean).length
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validatePortalStep(program: PortalProgram, step: string, a: PortalAnswers, opts: { deferTranscript?: boolean } = {}): FieldError[] {
  const errs: FieldError[] = []
  const req = (field: string, v: unknown) => { if (!filled(v)) errs.push({ field, kind: 'required' }) }

  if (program === 'scholars') {
    if (step === 'eligibility') {
      const el = a.eligibility ?? {}, c = el.conditions ?? {}
      for (const k of SCHOLARS_CONDITIONS) if (c[k] !== 'yes' && c[k] !== 'no') errs.push({ field: `cond_${k}`, kind: 'required' })
      if (!(SCHOLARS_PROGRAM_TYPES as readonly string[]).includes(el.programType ?? '')) errs.push({ field: 'programType', kind: 'required' })
      else if (el.programType === 'longCycle' && !(LONG_CYCLE_YEARS as readonly string[]).includes(el.longCycleYear ?? '')) errs.push({ field: 'longCycleYear', kind: 'required' })
      if (scholarsIneligible(el).length > 0) errs.push({ field: 'eligibility', kind: 'ineligible' })
      const refs = a.eligibility?.referrals ?? []
      if (refs.length === 0) errs.push({ field: 'referrals', kind: 'required' })
      else if (refs.includes('Other')) req('referralOther', a.eligibility?.referralOther)
    }
    if (step === 'applicantInfo') {
      const i = a.applicantInfo ?? {}
      req('firstName', i.firstName); req('lastName', i.lastName); req('phone', i.phone)
      for (const field of accommodationErrors(i)) errs.push({ field, kind: 'required' })
    }
    if (step === 'education') {
      const e = a.education ?? {}
      req('university', e.university); req('fieldOfStudy', e.fieldOfStudy); req('yearOfStudy', e.yearOfStudy)
      req('startDate', e.startDate); req('endDate', e.endDate); req('region', e.region); req('city', e.city)
      // The transcript stays required, but an applicant who does not have it yet
      // may pass this step and upload it before submitting; submit still blocks.
      if (!opts.deferTranscript && !a.files?.transcript?.blobPathname) errs.push({ field: 'transcript', kind: 'required' })
    }
    if (step === 'writtenResponse') {
      const text = a.writtenResponse?.text
      if (!filled(text)) errs.push({ field: 'text', kind: 'required' })
      else if (countWords(text) > SCHOLARS_RESPONSE_LIMIT) errs.push({ field: 'text', kind: 'limit' })
      // Serving as a Gwags Ambassador is part of the program: the applicant must accept it.
      if (a.writtenResponse?.ambassadorInterest !== true) errs.push({ field: 'ambassador', kind: 'required' })
    }
  }

  if (program === 'network') {
    if (step === 'organization') {
      const o = a.organization ?? {}
      req('orgName', o.orgName); req('country', o.country); req('region', o.region); req('city', o.city); req('teamSize', o.teamSize)
      if (!filled(o.yearEstablished)) errs.push({ field: 'yearEstablished', kind: 'required' })
      else if (!/^\d{4}$/.test(o.yearEstablished!.trim()) || +o.yearEstablished! > new Date().getFullYear()) errs.push({ field: 'yearEstablished', kind: 'invalid' })
      if (!(o.sectors ?? []).length) errs.push({ field: 'sectors', kind: 'required' })
      else if (o.sectors!.includes('Other')) req('sectorOther', o.sectorOther)
      if (o.legalStatus !== 'yes' && o.legalStatus !== 'no') errs.push({ field: 'legalStatus', kind: 'required' })
      if (o.legalStatus === 'yes' && !a.files?.legalDoc?.blobPathname) errs.push({ field: 'legalDoc', kind: 'required' })
      if (filled(o.orgEmail) && !EMAIL.test(o.orgEmail!.trim())) errs.push({ field: 'orgEmail', kind: 'invalid' })
    }
    if (step === 'contact') {
      const c = a.contact ?? {}
      req('firstName', c.firstName); req('lastName', c.lastName); req('role', c.role); req('phone', c.phone)
    }
    if (step === 'about') {
      const b = a.about ?? {}
      for (const k of ['q1', 'q2', 'q3'] as const) {
        if (!filled(b[k])) errs.push({ field: k, kind: 'required' })
        else if (countWords(b[k]) > NETWORK_LIMITS[k]) errs.push({ field: k, kind: 'limit' })
      }
      const refs = b.referrals ?? []
      if (refs.length === 0) errs.push({ field: 'referrals', kind: 'required' })
      else if (refs.includes('Other')) req('referralOther', b.referralOther)
    }
  }
  return errs
}
