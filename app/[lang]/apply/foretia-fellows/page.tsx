'use client'
import { useEffect, useRef, useState } from 'react'
import { useLang, langSwitch } from '@/lib/useLang'
import Link from '@/components/LocaleLink'
import { t, type Lang } from '@/lib/translations'
import WordCountTextarea from '@/components/WordCountTextarea'
import FileUploadField from '@/components/FileUploadField'
import { hasActiveVisit, markActiveVisit, useEndVisitOnLeave } from '@/lib/applyVisit'
import SearchableDropdown from '@/components/SearchableDropdown'
import MonthYearField from '@/components/MonthYearField'
import MultiSelectDropdown from '@/components/MultiSelectDropdown'
import { localizeError } from '@/lib/portal/errors'
import { PortalHeader, GatePage, PortalGate, PortalSidebar, MobileSteps, SectionHeading, ArcField, ReviewBlock, ReviewRow, ExpandableText, ReadOnlyContext, StayConnected } from '@/components/portal/Portal'
import AccommodationFields from '@/components/portal/AccommodationFields'
import { accommodationSlice, accommodationLines } from '@/lib/portal/accommodation'
import { YEAR_OF_STUDY, YEAR_OF_STUDY_LABELS_FR, RESEARCH_REFERRAL, RESEARCH_REFERRAL_LABELS_FR, CAMEROON_REGIONS, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'
import {
  RESEARCH_STEPS, ELIGIBILITY_CONDITIONS, STATEMENT_LIMITS,
  type EligibilityCondition, type StatementKey,
  type EducationRecord, type ApplicantInfo, type StatementsData,
} from '@/lib/research/steps'

const ACCEPT = '.pdf,.doc,.docx'
const MAX_FILE = 5 * 1024 * 1024

type RecommenderState = { status: string; firstName?: string; lastName?: string; email?: string }
interface DraftData {
  email: string
  answers: { applicantInfo?: ApplicantInfo; education?: EducationRecord[]; statements?: StatementsData; ambassadorAccepted?: boolean; transcript?: { originalFilename: string } }
  eligibility: { conditions?: Partial<Record<EligibilityCondition, 'yes' | 'no'>>; referrals?: string[]; referralOther?: string }
  currentStep: number
  status: string
  recommender: RecommenderState
}

/* Switching EN/FR changes the URL, which remounts the page. This cache keeps
   the portal's state across that remount so the switch is instant: no loading
   screen, no fresh fetch, and answers typed but not yet saved are kept. */
type Snapshot = {
  phase: 'gate' | 'app'; signedOut: boolean; data: DraftData | null; active: number; fromReview: boolean
  elig: Partial<Record<EligibilityCondition, 'yes' | 'no'>>; referrals: string[]; referralOther: string
  info: ApplicantInfo; education: EducationRecord[]; statements: StatementsData; ambassador: boolean; transcriptName: string
  rec: { firstName: string; lastName: string; email: string }; submitResult: { ref?: string } | null
}
let cache: Snapshot | null = null

export default function ResearchApplicationPage() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].researchApplicationPage
  const c = t[lang].common
  const pc = t[lang].portal

  // Only reuse state when this mount comes from a language switch.
  const cached = Date.now() - langSwitch.at < 5000 ? cache : null
  const [phase, setPhase] = useState<'loading' | 'gate' | 'app'>(cached?.phase ?? 'loading')
  const [signedOut, setSignedOut] = useState(cached?.signedOut ?? false)

  const [data, setData] = useState<DraftData | null>(cached?.data ?? null)
  const [active, setActive] = useState(cached?.active ?? 0)

  const [elig, setElig] = useState<Partial<Record<EligibilityCondition, 'yes' | 'no'>>>(cached?.elig ?? {})
  const [ineligible, setIneligible] = useState(false)
  const [emailError] = useState('')
  const [referrals, setReferrals] = useState<string[]>(cached?.referrals ?? [])
  const [referralOther, setReferralOther] = useState(cached?.referralOther ?? '')
  const [info, setInfo] = useState<ApplicantInfo>(cached?.info ?? {})
  const [education, setEducation] = useState<EducationRecord[]>(cached?.education ?? [{}])
  const [statements, setStatements] = useState<StatementsData>(cached?.statements ?? {})
  const [ambassador, setAmbassador] = useState(cached?.ambassador ?? false)
  const [transcriptName, setTranscriptName] = useState(cached?.transcriptName ?? '')
  const [rec, setRec] = useState(cached?.rec ?? { firstName: '', lastName: '', email: '' })

  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [changing, setChanging] = useState(false)
  // Short-lived confirmation under the letter card: 'changed' or 'resent'.
  const [letterNote, setLetterNote] = useState<'' | 'changed' | 'resent'>('')
  useEffect(() => {
    if (!letterNote) return
    const id = setTimeout(() => setLetterNote(''), 7000)
    return () => clearTimeout(id)
  }, [letterNote])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [fromReview, setFromReview] = useState(cached?.fromReview ?? false)
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState<{ ref?: string } | null>(cached?.submitResult ?? null)
  const [submitErrors, setSubmitErrors] = useState<{ step: string; errors: string[] }[]>([])
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const submittingRef = useRef(false)

  useEndVisitOnLeave('research')
  useEffect(() => { if (!cached) void loadDraft(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === 'loading') return
    cache = { phase, signedOut, data, active, fromReview, elig, referrals, referralOther, info, education, statements, ambassador, transcriptName, rec, submitResult }
  }, [phase, signedOut, data, active, fromReview, elig, referrals, referralOther, info, education, statements, ambassador, transcriptName, rec, submitResult])

  function hydrate(d: DraftData) {
    setData(d); setElig(d.eligibility?.conditions ?? {})
    setReferrals(d.eligibility?.referrals ?? [])
    setReferralOther(d.eligibility?.referralOther ?? '')
    const a = d.answers ?? {}
    setInfo(() => {
      const ai = { ...(a.applicantInfo ?? {}) }
      if (ai.phone && ai.phone.includes('+')) ai.phone = ''
      const edu0 = a.education?.[0] ?? {}
      return { ...ai, university: edu0.institution ?? ai.university ?? '', fieldOfStudy: edu0.fieldOfStudy ?? ai.fieldOfStudy ?? '', yearOfStudy: edu0.yearOfStudy ?? ai.yearOfStudy ?? '', city: edu0.city ?? ai.city ?? '', region: edu0.region ?? ai.region ?? '' }
    })
    setEducation((a.education?.length ? a.education : [{}]).map((r: EducationRecord) => ({
      ...r,
      startDate: r.startDate && /^\d{4}-\d{2}$/.test(r.startDate) ? r.startDate : '',
      endDate: r.endDate && /^\d{4}-\d{2}$/.test(r.endDate) ? r.endDate : '',
    })))
    setStatements(a.statements ?? {})
    setAmbassador(a.ambassadorAccepted === true)
    setTranscriptName(a.transcript?.originalFilename ?? '')
    setRec({ firstName: d.recommender?.firstName ?? '', lastName: d.recommender?.lastName ?? '', email: d.recommender?.email ?? '' })
    setActive(Math.min(d.currentStep, RESEARCH_STEPS.length))
  }

  async function loadDraft(initial = false) {
    // A fresh visit never resumes silently: drop any leftover session and ask for the code.
    if (initial && !hasActiveVisit('research')) {
      await fetch('/api/apply/research/logout', { method: 'POST' }).catch(() => {})
      setPhase('gate'); return
    }
    try { const res = await fetch('/api/apply/research/draft'); if (res.ok) { hydrate(await res.json()); setPhase('app') } else if (initial) setPhase('gate') } catch { if (initial) setPhase('gate') }
  }
  async function signOut() {
    await fetch('/api/apply/research/logout', { method: 'POST' }).catch(() => {})
    setData(null); setActive(0); setFromReview(false); setErrors({}); setSignedOut(true); setPhase('gate')
    window.scrollTo(0, 0)
  }
  // Leaving a page drops the last submit attempt's error box: it described the old state.
  function goTo(i: number) { setErrors({}); setSubmitErrors([]); setActive(i); window.scrollTo(0, 0) }

  function sliceFor(stepIdx: number): Record<string, unknown> {
    const key = RESEARCH_STEPS[stepIdx]
    if (key === 'eligibility') return { conditions: elig, referrals, referralOther }
    if (key === 'applicantInfo') { return { applicantInfo: { firstName: info.firstName, lastName: info.lastName, phone: info.phone, preferredLanguage: info.preferredLanguage, ...accommodationSlice(info) } } }
    if (key === 'education') { const updated = education.map((r, i) => i === 0 ? { ...r, institution: info.university, fieldOfStudy: info.fieldOfStudy, yearOfStudy: info.yearOfStudy, city: info.city, region: info.region } : { ...r, city: r.city, region: r.region }); return { education: updated } }
    if (key === 'statements') return { statements, ambassadorAccepted: ambassador }
    return {}
  }

  async function saveStep(advance: boolean) {
    if (!data) return; setBusy(true); setErrors({}); setIneligible(false)
    const stepKey = RESEARCH_STEPS[active]
    try {
      const res = await fetch('/api/apply/research/draft', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step: stepKey, data: sliceFor(active), advance }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErrors({ general: localizeError(j.error, lang, p.review.error) }); return }
      // Save Draft: the draft is stored whatever its state, so sign out.
      if (!advance) { await signOut(); return }
      setData(d => d ? { ...d, currentStep: j.currentStep ?? d.currentStep } : d)
      if (stepKey === 'eligibility') setIneligible(Object.values(elig).includes('no'))
      if (!j.ok) {
          const errs: Record<string, string> = {}
          const fieldMap: Record<string, string> = {
            'first name': 'firstName', 'last name': 'lastName', 'phone': 'phone', 'preferred language': 'preferredLanguage',
            'university': 'university', 'field of study': 'fieldOfStudy', 'year of study': 'yearOfStudy',
            'institution': 'institution', 'degree': 'degree', 'organization': 'organization',
            'interest': 'interest', 'learn': 'learn', 'collaborate': 'collaborate', 'future': 'future',
            'transcript': 'transcript', 'education': 'education', 'eligibility': 'eligibility',
            'city': 'city', 'region': 'region', 'start date': 'start', 'expected graduation': 'graduation',
            'referral details': 'referralOther', 'referral': 'referral',
          }
          const REQ = lang === 'en' ? 'This field is required.' : 'Ce champ est obligatoire.'
          for (const e of (j.errors ?? []) as string[]) {
            if (e.startsWith('prior_') || e.startsWith('cond_') || e.startsWith('acc_')) { errs[e] = REQ; continue }
            if (e.startsWith('All eligibility')) continue
            if (e === 'ambassador_required') { errs.ambassador = REQ; continue }
            const lower = e.toLowerCase()
            let matched = false
            for (const [phrase, key] of Object.entries(fieldMap)) {
              if (lower.includes(phrase)) { errs[key] = lower.includes('required') ? REQ : e; matched = true; break }
            }
            if (!matched) errs['general'] = errs['general'] ? errs['general'] + ' ' + e : e
          }
          setErrors(errs); return
        }
      setErrors({})
      if (fromReview) { setFromReview(false); goTo(RESEARCH_STEPS.length) } else goTo(active + 1)
    } catch { setErrors({ general: p.review.error }) } finally { setBusy(false) }
  }

  async function uploadTranscript(file: File | null) {
    if (!file) { setTranscriptName(''); return }; setErrors({})
    // A successful upload can resolve a step named in the submit error box.
    const fd = new FormData(); fd.append('field', 'transcript'); fd.append('file', file)
    try { const res = await fetch('/api/apply/research/upload', { method: 'POST', body: fd }); const j = await res.json().catch(() => ({})); if (res.ok) { setSubmitErrors([]); setTranscriptName(j.originalFilename || file.name) } else setErrors({ transcript: localizeError(j.error, lang, p.review.error) }) } catch { setErrors({ transcript: p.review.error }) }
  }

  async function inviteRecommender() {
    setBusy(true); setErrors({})
    try { const res = await fetch('/api/apply/research/recommender', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...rec, email: rec.email.trim(), lang }) }); const j = await res.json().catch(() => ({})); if (res.ok) { setData(d => d ? { ...d, recommender: { ...rec, email: rec.email.trim(), status: j.status === 'submitted' ? 'submitted' : 'pending' } } : d); if (changing) { setChanging(false); setLetterNote('changed') } } else setErrors({ recommender: localizeError(j.error, lang, p.review.error) }) } catch { setErrors({ recommender: p.review.error }) } finally { setBusy(false) }
  }

  /* Sends the same recommender a fresh link (the previous one stops working). */
  async function resendLink() {
    const r = data?.recommender
    if (!r || busy) return
    setBusy(true); setErrors({})
    try {
      const res = await fetch('/api/apply/research/recommender', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: r.firstName, lastName: r.lastName, email: r.email, lang }) })
      const j = await res.json().catch(() => ({}))
      if (res.ok) setLetterNote('resent'); else setErrors({ recommender: localizeError(j.error, lang, p.review.error) })
    } catch { setErrors({ recommender: p.review.error }) } finally { setBusy(false) }
  }

  async function submitApplication() {
    if (submittingRef.current) return; submittingRef.current = true; setSubmitting(true); setSubmitErrors([])
    try { const res = await fetch('/api/apply/research/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotencyKey, lang }) }); const j = await res.json().catch(() => ({})); if (res.ok) { setSubmitResult({ ref: j.referenceId }); setData(d => d ? { ...d, status: 'submitted' } : d) } else if (j.incomplete) setSubmitErrors(j.incomplete); else setSubmitErrors([{ step: 'review', errors: [localizeError(j.error, lang, p.review.error)] }]) } catch { setSubmitErrors([{ step: 'review', errors: [p.review.error] }]) } finally { setSubmitting(false); submittingRef.current = false }
  }

  const stepLabels = [p.steps.eligibility, p.steps.applicantInfo, p.steps.education, p.steps.statements, p.steps.recommender, p.steps.review]
  const currentStep = data?.currentStep ?? 0
  const recDone = data?.recommender?.status === 'submitted'
  const isSubmitted = !!submitResult || data?.status === 'submitted'

  /* While the letter is pending after submission, refresh its status in the background. */
  useEffect(() => {
    if (!isSubmitted || recDone || phase !== 'app') return
    let stop = false
    async function check() {
      if (document.hidden) return
      try {
        const res = await fetch('/api/apply/research/draft', { cache: 'no-store' })
        if (!res.ok || stop) return
        const d = await res.json()
        if (d?.recommender?.status === 'submitted') setData(prev => prev ? { ...prev, recommender: d.recommender } : prev)
      } catch { /* ignore */ }
    }
    const id = setInterval(check, 3000)
    document.addEventListener('visibilitychange', check)
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [isSubmitted, recDone, phase])

  /* ── Gate (email + code) ─────────────────────────────────────────── */
  if (phase === 'loading') return <GatePage lang={lang} toggleLang={toggleLang} portalTitle={pc.title}>{null}</GatePage>
  if (phase === 'gate') return (
    <GatePage lang={lang} toggleLang={toggleLang} portalTitle={pc.title}>
      <PortalGate apiBase="/api/apply/research" lang={lang} labels={p.gate} errorText={p.review.error} notice={signedOut} onVerified={() => { markActiveVisit('research'); setSignedOut(false); return loadDraft() }} />
    </GatePage>
  )

  /* ── Application portal ──────────────────────────────────────────── */
  return (
    <div className="arc-shell">
      <PortalHeader lang={lang} toggleLang={toggleLang} email={data?.email} portalTitle={pc.title} />

      <div className="arc-body">
        {!isSubmitted && <PortalSidebar programName={lang === 'en' ? 'Foretia Fellows Program' : 'Programme Foretia Fellows'} steps={stepLabels} currentStep={currentStep} active={active}
          attention={!transcriptName && currentStep > 2 ? [2] : []}
          onSelect={i => { setFromReview(false); goTo(i) }} resourcesLabel={pc.resources}
          resources={[{ label: pc.programPage, href: '/initiatives/foretia-fellows' }, { label: pc.faq, href: '/initiatives/foretia-fellows/faq' }]} />}

        {/* Content */}
        <main className="arc-main">
          <div className="arc-gradient-top" />
          <div className="arc-content">
            {!isSubmitted && <MobileSteps steps={stepLabels} currentStep={currentStep} active={active} onSelect={i => { setFromReview(false); goTo(i) }} stepWord={pc.step} ofWord={pc.of} />}
            {isSubmitted && !viewing ? (<>
              <div className="arc-submitted">
                <h1 className="arc-page-title">{p.review.success}</h1>
                <p className="arc-body-text">{(recDone ? p.review.successBody : p.review.successBodyPending).replace('{program}', lang === 'en' ? 'Foretia Fellows Program' : 'Programme Foretia Fellows')}</p>
                <div className="arc-letter-card">
                  <div className="arc-letter-top">
                    <p className="arc-letter-heading">{p.recommender.letterHeading}</p>
                    <span className={recDone ? 'arc-pill arc-pill-done' : 'arc-pill arc-pill-pending'}>{recDone ? p.recommender.pillReceived : p.recommender.pillPending}</span>
                  </div>
                  {data?.recommender && data.recommender.status !== 'none' && (<>
                    <p className="arc-letter-line"><span className="arc-letter-key">{p.recommender.recommenderLabel}</span>{data.recommender.firstName} {data.recommender.lastName}</p>
                    <p className="arc-letter-line"><span className="arc-letter-key">{p.recommender.email}</span>{data.recommender.email}</p>
                  </>)}
                  <p className="arc-letter-note">{recDone ? p.recommender.letterNextDone : p.recommender.letterNextPending}</p>
                  {letterNote === 'changed' && !changing && <p className="arc-letter-note">{p.recommender.changed}</p>}
                  {letterNote === 'resent' && !changing && <p className="arc-letter-note">{p.recommender.resentTo.replace('{email}', data?.recommender?.email ?? '')}</p>}
                  {!recDone && !changing && (
                    <div className="arc-letter-actions">
                      <button className="arc-text-btn arc-fx-link" disabled={busy} onClick={resendLink}>{p.recommender.resend}</button>
                      <button className="arc-text-btn arc-fx-link" onClick={() => { setLetterNote(''); setErrors({}); setChanging(true) }}>{p.recommender.change}</button>
                    </div>
                  )}
                  {errors.recommender && !changing && !recDone && <p className="arc-field-error">{errors.recommender}</p>}
                  {!recDone && changing && (<div className="arc-letter-form">
                    <p className="arc-letter-heading">{p.recommender.newRecommender}</p>
                    <div className="arc-field-row">
                      <ArcField label={p.recommender.firstName} req><input className="arc-input" value={rec.firstName} onChange={e => setRec({ ...rec, firstName: e.target.value })} /></ArcField>
                      <ArcField label={p.recommender.lastName} req><input className="arc-input" value={rec.lastName} onChange={e => setRec({ ...rec, lastName: e.target.value })} /></ArcField>
                    </div>
                    <ArcField label={p.recommender.email} req><input className="arc-input" type="email" value={rec.email} onChange={e => setRec({ ...rec, email: e.target.value })} /></ArcField>
                    {errors.recommender && <p className="arc-field-error">{errors.recommender}</p>}
                    <div className="arc-letter-buttons">
                      <button className="arc-btn-secondary" disabled={busy || !rec.firstName || !rec.lastName || !rec.email} onClick={inviteRecommender}>{p.recommender.invite}</button>
                      <button className="arc-text-btn" onClick={() => { setChanging(false); setErrors({}) }}>{p.recommender.cancel}</button>
                    </div>
                  </div>)}
                </div>
                <Link href="/initiatives/foretia-fellows" className="arc-btn-continue arc-return-btn">{pc.returnToProgram}</Link>
                <button className="arc-text-btn arc-fx-link arc-view-btn" onClick={() => { setActive(5); setViewing(true); window.scrollTo(0, 0) }}>{pc.viewApplication}</button>
                <StayConnected copy={pc.stayConnected} program="fellows" />
              </div>
            </>) : (<ReadOnlyContext.Provider value={isSubmitted}>
              {/* Step 0: Eligibility */}
              {active === 0 && (<>
                <h1 className="arc-page-title">{p.steps.eligibility}</h1>
                <p className="arc-page-sub">{pc.saveNotice}</p>
                <SectionHeading>{lang === 'en' ? 'Conditions' : 'Conditions'}</SectionHeading>
                <p className="arc-body-text">{p.eligibility.intro}</p>
                {ELIGIBILITY_CONDITIONS.map(key => (
                  <div className="arc-elig-item" key={key}>
                    <p className="arc-body-text" style={{ margin: '0 0 8px' }}>{p.eligibility.conditions[key]} <span className="arc-req">*</span></p>
                    <SearchableDropdown error={!!errors[`cond_${key}`]} searchable={false} options={['yes', 'no']} labels={{ yes: p.eligibility.yes, no: p.eligibility.no }} value={elig[key] ?? ''} onChange={v => setElig(e => ({ ...e, [key]: v as 'yes' | 'no' }))} placeholder={lang === 'en' ? 'Select...' : 'S\u00e9lectionner...'} noMatchesText={c.noMatches} />
                    {errors[`cond_${key}`] && <p className="arc-field-error">{errors[`cond_${key}`]}</p>}
                  </div>
                ))}
                {ineligible && <p className="arc-error" style={{ marginTop: 20 }}>{p.eligibility.ineligible}</p>}

                <SectionHeading>{p.eligibility.referralHeading}</SectionHeading>
                <p className="arc-body-text">{p.eligibility.referralLabel} <span className="arc-req">*</span></p>
                <div className="arc-field">
                  <MultiSelectDropdown
                    options={RESEARCH_REFERRAL}
                    values={referrals}
                    onChange={setReferrals}
                    labels={lang === 'fr' ? RESEARCH_REFERRAL_LABELS_FR : undefined}
                    removeLabel={c.remove}
                    placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'}
                    noMatchesText={c.noMatches}
                    error={!!errors.referral}
                    belowTrigger={referrals.includes('Other') ? (<>
                      <input className="arc-input" style={{ marginTop: 8 }} placeholder={lang === 'fr' ? 'Veuillez pr\u00e9ciser' : 'Please specify'} value={referralOther} onChange={e => setReferralOther(e.target.value)} />
                      {errors.referralOther && <p className="arc-field-error">{errors.referralOther}</p>}
                    </>) : undefined}
                  />
                  {errors.referral && <p className="arc-field-error">{errors.referral}</p>}
                </div>
              </>)}

              {/* Step 1: Applicant Info */}
              {active === 1 && (<>
                <h1 className="arc-page-title">{p.steps.applicantInfo}</h1>
                <p className="arc-page-sub">{p.intro}</p>
                <SectionHeading>{lang === 'en' ? 'Personal Details' : 'Informations personnelles'}</SectionHeading>
                <div className="arc-field-row">
                  <ArcField label={p.applicant.firstName} req error={errors.firstName}><input className="arc-input" value={info.firstName ?? ''} onChange={e => setInfo({ ...info, firstName: e.target.value })} /></ArcField>
                  <ArcField label={p.applicant.lastName} req error={errors.lastName}><input className="arc-input" value={info.lastName ?? ''} onChange={e => setInfo({ ...info, lastName: e.target.value })} /></ArcField>
                </div>
                <SectionHeading>{lang === 'en' ? 'Contact Details' : 'Coordonnées'}</SectionHeading>
                <div className="arc-field-row">
                  <ArcField label={lang === 'en' ? 'Email Address' : 'Adresse e-mail'} req error={emailError || errors.email}>
                    <input className="arc-input" type="email" value={data?.email ?? ''} readOnly />
                  </ArcField>
                  <ArcField label={p.applicant.phone} req error={errors.phone}>
                    <input className="arc-input" type="tel" value={info.phone ?? ''} onChange={e => setInfo({ ...info, phone: e.target.value })} />
                  </ArcField>
                </div>
                <SectionHeading>{lang === 'en' ? 'Language Preference' : 'Pr\u00e9f\u00e9rence linguistique'}</SectionHeading>
                <p className="arc-body-text">{lang === 'en' ? 'The program operates in both English and French. Your language preference will be considered when matching you to a host laboratory.' : 'Le programme se d\u00e9roule en anglais et en fran\u00e7ais. Votre pr\u00e9f\u00e9rence linguistique sera prise en compte lors de votre affectation \u00e0 un laboratoire d\u2019accueil.'}</p>
                <ArcField label={lang === 'en' ? 'Preferred Language' : 'Langue pr\u00e9f\u00e9r\u00e9e'} req error={errors.preferredLanguage}>
                  <SearchableDropdown error={!!errors.preferredLanguage} searchable={false} options={['English', 'French']} labels={lang === 'fr' ? { English: 'Anglais', French: 'Fran\u00e7ais' } : undefined} value={info.preferredLanguage ?? ''} onChange={v => setInfo({ ...info, preferredLanguage: v })} placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'} noMatchesText={c.noMatches} />
                </ArcField>
                <AccommodationFields program="fellows" lang={lang as Lang} value={info} onChange={next => setInfo({ ...info, ...next })} errors={errors} />
              </>)}

              {/* Step 2: Education */}
              {active === 2 && (<>
                <h1 className="arc-page-title">{p.steps.education}</h1>
                <p className="arc-page-sub">{p.education.intro}</p>

                <SectionHeading>{lang === 'en' ? 'Current Institution' : 'Établissement actuel'}</SectionHeading>
                <ArcField label={lang === 'en' ? 'University Name' : "Nom de l\u2019universit\u00e9"} req error={errors.university}><input className="arc-input" value={info.university ?? ''} onChange={e => setInfo({ ...info, university: e.target.value })} /></ArcField>
                <div className="arc-field-row">
                  <ArcField label={p.education.fieldOfStudy} req error={errors.fieldOfStudy}><input className="arc-input" value={info.fieldOfStudy ?? ''} onChange={e => setInfo({ ...info, fieldOfStudy: e.target.value })} /></ArcField>
                  <ArcField label={p.applicant.yearOfStudy} req error={errors.yearOfStudy}>
                    <SearchableDropdown searchable={false} options={YEAR_OF_STUDY} labels={lang === 'fr' ? YEAR_OF_STUDY_LABELS_FR : undefined} value={info.yearOfStudy ?? ''} onChange={v => setInfo({ ...info, yearOfStudy: v })} placeholder={p.applicant.yearPlaceholder} noMatchesText={c.noMatches} />
                  </ArcField>
                </div>
                <div className="arc-field-row">
                  <ArcField label={lang === 'en' ? 'Start Date' : 'Date de d\u00e9but'} req error={errors.start}>
                    <MonthYearField value={education[0]?.startDate ?? ''} onChange={v => setEducation(education.map((x, j) => j === 0 ? { ...x, startDate: v } : x))} lang={lang as Lang} />
                  </ArcField>
                  <ArcField label={lang === 'en' ? 'Expected Graduation Date' : 'Date pr\u00e9vue d\u2019obtention du dipl\u00f4me'} req error={errors.graduation}>
                    <MonthYearField value={education[0]?.endDate ?? ''} onChange={v => setEducation(education.map((x, j) => j === 0 ? { ...x, endDate: v } : x))} lang={lang as Lang} minValue={education[0]?.startDate} />
                  </ArcField>
                </div>
                <div className="arc-field-row">
                  <ArcField label={lang === 'en' ? 'Region' : 'R\u00e9gion'} req error={errors.region}><SearchableDropdown searchable={false} options={CAMEROON_REGIONS} labels={lang === 'fr' ? CAMEROON_REGIONS_LABELS_FR : undefined} value={info.region ?? ''} onChange={v => setInfo({ ...info, region: v })} placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'} noMatchesText={c.noMatches} /></ArcField>
                  <ArcField label={lang === 'en' ? 'City' : 'Ville'} req error={errors.city}><input className="arc-input" value={info.city ?? ''} onChange={e => setInfo({ ...info, city: e.target.value })} /></ArcField>
                </div>

                {education.length > 1 && (<>
                  <SectionHeading>{lang === 'en' ? 'Prior Institutions' : 'Établissements antérieurs'}</SectionHeading>
                  <p className="arc-hint">{p.education.priorIntro}</p>
                  {education.slice(1).map((r, i) => {
                    const idx = i + 1
                    return (
                      <div key={idx} style={{ marginBottom: 28 }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
                          <button className="arc-text-btn" onClick={() => setEducation(education.filter((_, j) => j !== idx))}>{p.education.remove} &times;</button>
                        </div>
                        <ArcField label={lang === 'en' ? 'University Name' : "Nom de l\u2019universit\u00e9"} req error={errors[`prior_${i+1}_institution`]}><input className="arc-input" value={r.institution ?? ''} onChange={e => setEducation(education.map((x, j) => j === idx ? { ...x, institution: e.target.value } : x))} /></ArcField>
                        <ArcField label={p.education.fieldOfStudy} req error={errors[`prior_${i+1}_field`]}><input className="arc-input" value={r.fieldOfStudy ?? ''} onChange={e => setEducation(education.map((x, j) => j === idx ? { ...x, fieldOfStudy: e.target.value } : x))} /></ArcField>
                        <div className="arc-field-row">
                          <ArcField label={p.education.startDate} req error={errors[`prior_${i+1}_start`]}><MonthYearField value={r.startDate ?? ''} onChange={v => setEducation(education.map((x, j) => j === idx ? { ...x, startDate: v } : x))} lang={lang as Lang} /></ArcField>
                          <ArcField label={p.education.endDate} req error={errors[`prior_${i+1}_end`]}><MonthYearField value={r.endDate ?? ''} onChange={v => setEducation(education.map((x, j) => j === idx ? { ...x, endDate: v } : x))} lang={lang as Lang} /></ArcField>
                        </div>
                        <div className="arc-field-row">
                          <ArcField label={lang === 'en' ? 'Region' : 'R\u00e9gion'} req error={errors[`prior_${i+1}_region`]}><SearchableDropdown searchable={false} options={CAMEROON_REGIONS} labels={lang === 'fr' ? CAMEROON_REGIONS_LABELS_FR : undefined} value={r.region ?? ''} onChange={v => setEducation(education.map((x, j) => j === idx ? { ...x, region: v } : x))} placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'} noMatchesText={c.noMatches} /></ArcField>
                          <ArcField label={lang === 'en' ? 'City' : 'Ville'} req error={errors[`prior_${i+1}_city`]}><input className="arc-input" value={r.city ?? ''} onChange={e => setEducation(education.map((x, j) => j === idx ? { ...x, city: e.target.value } : x))} /></ArcField>
                        </div>
                      </div>
                    )
                  })}
                </>)}
                <button className="arc-add-btn" onClick={() => setEducation([...education, {}])}>+ {p.education.addRecord}</button>

                <SectionHeading>{p.education.transcript} <span className="arc-req">*</span></SectionHeading>
                <p className="arc-hint">{p.education.transcriptHelp}</p>
                {!transcriptName && <p className="arc-hint arc-defer-note"><strong>{pc.noteLabel}</strong> {pc.transcriptNote}</p>}
                <FileUploadField file={null} onChange={uploadTranscript} accept={ACCEPT} formatsLabel="PDF, DOC, DOCX" maxSizeBytes={MAX_FILE} maxSizeLabel={lang === 'en' ? '5MB' : '5 Mo'} chooseLabel={transcriptName ? (lang === 'en' ? 'Replace file' : 'Remplacer le fichier') : (lang === 'en' ? 'Choose a file' : 'Choisir un fichier')} removeLabel={p.education.remove} invalidTypeError={c.fileInvalidType} tooLargeError={c.fileTooLarge} />
                {transcriptName && <p className="arc-uploaded">{'✓'} {transcriptName}</p>}
                {errors.transcript && <p className="arc-field-error">{errors.transcript}</p>}
              </>)}



              {/* Step 3: Statements */}
              {active === 3 && (<>
                <h1 className="arc-page-title">{p.steps.statements}</h1>
                <p className="arc-page-sub">{p.statements.intro}</p>
                {(Object.keys(STATEMENT_LIMITS) as StatementKey[]).map(key => (
                  <div key={key} className="arc-statement-block">
                    <SectionHeading>{p.statements.titles[key]} <span className="arc-req">*</span></SectionHeading>
                    <p className="arc-body-text">{p.statements.prompts[key]} <span style={{ fontWeight: 500 }}>({lang === 'en' ? 'Limit' : 'Limite'}: {STATEMENT_LIMITS[key]} {c.words})</span></p>
                    <WordCountTextarea value={statements[key] ?? ''} onChange={v => setStatements({ ...statements, [key]: v })} maxWords={STATEMENT_LIMITS[key]} wordsLabel={c.words} rows={8} error={!!errors[key]} />
                    {errors[key] && <p className="arc-field-error">{errors[key]}</p>}
                  </div>
                ))}
                <SectionHeading>{p.ambassador.heading} <span className="arc-req">*</span></SectionHeading>
                <label className="arc-check">
                  <input type="checkbox" checked={ambassador} onChange={e => setAmbassador(e.target.checked)} />
                  <span>{p.ambassador.commitment}</span>
                </label>
                {errors.ambassador && <p className="arc-field-error">{errors.ambassador}</p>}
              </>)}

              {/* Step 4: Recommender */}
              {active === 4 && (<>
                <h1 className="arc-page-title">{p.steps.recommender}</h1>
                <p className="arc-page-sub">{p.recommender.intro}</p>
                {!recDone && <p className="arc-hint arc-rec-note"><strong>{p.recommender.noteLabel}</strong> {p.recommender.note}</p>}
                <SectionHeading>{lang === 'en' ? 'Reference' : 'Référence'}</SectionHeading>
                <div className="arc-field-row">
                  <ArcField label={p.recommender.firstName} req><input className="arc-input" readOnly={recDone} value={rec.firstName} onChange={e => setRec({ ...rec, firstName: e.target.value })} /></ArcField>
                  <ArcField label={p.recommender.lastName} req><input className="arc-input" readOnly={recDone} value={rec.lastName} onChange={e => setRec({ ...rec, lastName: e.target.value })} /></ArcField>
                </div>
                <ArcField label={p.recommender.email} req><input className="arc-input" type="email" readOnly={recDone} value={rec.email} onChange={e => setRec({ ...rec, email: e.target.value })} /></ArcField>
                {!recDone && (<div style={{ marginTop: 20 }}>
                  <button className="arc-btn-secondary" disabled={busy || !rec.firstName || !rec.lastName || !rec.email} onClick={inviteRecommender}>{data?.recommender?.status && data?.recommender?.status !== 'none' ? p.recommender.resend : p.recommender.invite}</button>
                
                  {errors.recommender && <p className="arc-field-error">{errors.recommender}</p>}
                </div>)}

                {data?.recommender?.status === 'pending' && <p className="arc-status-pending">{p.recommender.statusPending}</p>}
                {recDone && <p className="arc-status-done">{'✓'} {p.recommender.statusSubmitted}</p>}
              </>)}

              {/* Step 5: Review */}
              {active === 5 && (<>
                <h1 className="arc-page-title">{isSubmitted ? pc.yourApplication : p.review.heading}</h1>
                {!isSubmitted && <p className="arc-page-sub">{p.review.intro}</p>}
                {(() => {
                  const en = lang === 'en'
                  const dash = '\u2014'
                  const v = (x?: string) => (x && x.trim()) ? x : dash
                  const mmyy = (x?: string) => x && /^\d{4}-\d{2}$/.test(x) ? `${x.slice(5)} / ${x.slice(0, 4)}` : dash
                  const region = (x?: string) => v(x && lang === 'fr' ? (CAMEROON_REGIONS_LABELS_FR as Record<string, string>)[x] ?? x : x)
                  const year = (x?: string) => v(x && lang === 'fr' ? (YEAR_OF_STUDY_LABELS_FR as Record<string, string>)[x] ?? x : x)
                  const ref = (x: string) => x === 'Other' && referralOther.trim() ? `${en ? 'Other' : 'Autre'}: ${referralOther}` : (lang === 'fr' ? (RESEARCH_REFERRAL_LABELS_FR as Record<string, string>)[x] ?? x : x)
                  const langLabel = (x?: string) => v(x && lang === 'fr' ? ({ English: 'Anglais', French: 'Fran\u00e7ais' } as Record<string, string>)[x] ?? x : x)
                  const Row = ({ k, val }: { k: string; val: React.ReactNode }) => <ReviewRow k={k} v={val} />
                  const Block = ({ step, title, children }: { step: number; title: string; children: React.ReactNode }) => (
                    <ReviewBlock title={title} editLabel={pc.edit} onEdit={() => { setFromReview(true); goTo(step) }}>{children}</ReviewBlock>
                  )
                  const recStatus = data?.recommender?.status === 'submitted' ? (en ? 'Letter received' : 'Lettre re\u00e7ue') : data?.recommender?.status === 'pending' ? (en ? 'Invited, letter not yet received' : 'Invitation envoy\u00e9e, lettre en attente') : (en ? 'Not yet invited' : 'Pas encore invit\u00e9(e)')
                  return (<>
                    <Block step={0} title={p.steps.eligibility}>
                      <dl className="arc-rv-list">
                        <Row k="Conditions" val={en ? 'All conditions confirmed' : 'Toutes les conditions confirmées'} />
                        <Row k={en ? 'How did you hear about this program?' : 'Comment avez-vous connu ce programme\u00a0?'} val={referrals.length ? referrals.map(ref).join(', ') : dash} />
                      </dl>
                    </Block>
                    <Block step={1} title={p.steps.applicantInfo}>
                      <dl className="arc-rv-list">
                        <Row k={p.applicant.firstName} val={v(info.firstName)} />
                        <Row k={p.applicant.lastName} val={v(info.lastName)} />
                        <Row k={en ? 'Email Address' : 'Adresse e-mail'} val={v(data?.email)} />
                        <Row k={p.applicant.phone} val={v(info.phone)} />
                        <Row k={en ? 'Preferred Language' : 'Langue pr\u00e9f\u00e9r\u00e9e'} val={langLabel(info.preferredLanguage)} />
                        <Row k={pc.accommodation.heading} val={(() => { const l = accommodationLines(info, r => region(r)); return l.length ? l.map((x, i) => <span key={i} style={{ display: 'block' }}>{x}</span>) : dash })()} />
                      </dl>
                    </Block>
                    <Block step={2} title={p.steps.education}>
                      <h3 className="arc-rv-sub">{en ? 'Current Institution' : '\u00c9tablissement actuel'}</h3>
                      <dl className="arc-rv-list">
                        <Row k={en ? 'University Name' : "Nom de l\u2019universit\u00e9"} val={v(info.university)} />
                        <Row k={p.education.fieldOfStudy} val={v(info.fieldOfStudy)} />
                        <Row k={p.applicant.yearOfStudy} val={year(info.yearOfStudy)} />
                        <Row k={en ? 'Start Date' : 'Date de d\u00e9but'} val={mmyy(education[0]?.startDate)} />
                        <Row k={en ? 'Expected Graduation Date' : 'Date pr\u00e9vue d\u2019obtention du dipl\u00f4me'} val={mmyy(education[0]?.endDate)} />
                        <Row k={en ? 'Region' : 'R\u00e9gion'} val={v(info.region ? region(info.region) : '')} />
                        <Row k={en ? 'City' : 'Ville'} val={v(info.city)} />
                      </dl>
                      {education.slice(1).map((r, i) => (
                        <div key={i}>
                          <h3 className="arc-rv-sub">{en ? 'Prior Institution' : '\u00c9tablissement ant\u00e9rieur'}{education.length > 2 ? ` ${i + 1}` : ''}</h3>
                          <dl className="arc-rv-list">
                            <Row k={en ? 'University Name' : "Nom de l\u2019universit\u00e9"} val={v(r.institution)} />
                            <Row k={p.education.fieldOfStudy} val={v(r.fieldOfStudy)} />
                            <Row k={p.education.startDate} val={mmyy(r.startDate)} />
                            <Row k={p.education.endDate} val={mmyy(r.endDate)} />
                            <Row k={en ? 'Region' : 'R\u00e9gion'} val={v(r.region ? region(r.region) : '')} />
                            <Row k={en ? 'City' : 'Ville'} val={v(r.city)} />
                          </dl>
                        </div>
                      ))}
                      <dl className="arc-rv-list"><Row k={p.education.transcript} val={transcriptName || <span className="arc-rv-missing">{pc.notUploaded}</span>} /></dl>
                    </Block>
                    <Block step={3} title={p.steps.statements}>
                      {(Object.keys(STATEMENT_LIMITS) as (keyof typeof STATEMENT_LIMITS)[]).map(key => (
                        <div key={key} className="arc-rv-essay">
                          <h3 className="arc-rv-sub">{p.statements.titles[key]}</h3>
                          <p className="arc-rv-prompt arc-rv-prompt-written">{p.statements.prompts[key]}</p>
                          <ExpandableText text={statements[key]} empty={dash} moreLabel={pc.seeMore} lessLabel={pc.seeLess} />
                        </div>
                      ))}
                    </Block>
                    <Block step={3} title={p.ambassador.heading}>
                      <p className="arc-rv-prompt">{p.ambassador.commitment}</p>
                      <p className="arc-rv-text">{ambassador ? p.ambassador.accepted : <span className="arc-rv-missing">{p.ambassador.notAccepted}</span>}</p>
                    </Block>
                    <Block step={4} title={p.steps.recommender}>
                      <dl className="arc-rv-list">
                        <Row k={p.recommender.firstName} val={v(data?.recommender?.firstName ?? rec.firstName)} />
                        <Row k={p.recommender.lastName} val={v(data?.recommender?.lastName ?? rec.lastName)} />
                        <Row k={p.recommender.email} val={v(data?.recommender?.email ?? rec.email)} />
                        <Row k={en ? 'Status' : 'Statut'} val={<span style={{ color: data?.recommender?.status === 'submitted' ? '#2d7a2d' : '#c0392b' }}>{recStatus}</span>} />
                      </dl>
                    </Block>
                  </>)
                })()}
                {submitErrors.some(e => e.step !== 'review') && (
                  <div className="arc-error-box">
                    <p style={{ margin: '0 0 8px', fontWeight: 600 }}>{submitErrors.filter(e => e.step !== 'review').length === 1 ? p.review.incompleteHeadingOne : p.review.incompleteHeading}</p>
                    <ul>{submitErrors.filter(e => e.step !== 'review').map((e, i) => (
                      <li key={i}>{(p.steps as Record<string, string>)[e.step] ?? e.step}: {e.errors.every(x => x.toLowerCase().includes('transcript')) ? pc.transcriptMissing : pc.incomplete}</li>
                    ))}</ul>
                  </div>
                )}
                {submitErrors.filter(e => e.step === 'review').map((e, i) => <p key={i} className="arc-error" style={{ marginTop: 16 }}>{e.errors[0]}</p>)}
              </>)}

              {errors.general && <p className="arc-error" style={{ marginTop: 16 }}>{errors.general}</p>}


              {/* Bottom buttons */}
              <div className="arc-actions">
                {isSubmitted && <button className="arc-btn-continue" onClick={() => setViewing(false)}>{pc.backToConfirmation}</button>}
                {!isSubmitted && active < 5 && <button className="arc-btn-draft" disabled={busy} onClick={() => saveStep(false)}>{p.nav.saveDraft}</button>}
                {!isSubmitted && active < 5 && <button className="arc-btn-continue" disabled={busy} onClick={() => saveStep(true)}>{fromReview ? pc.nav.saveReturn : active === 0 ? p.nav.saveEligibility : p.nav.saveContinue}</button>}
                {!isSubmitted && active === 5 && <button className="arc-btn-continue" disabled={submitting} onClick={submitApplication}>{submitting ? p.review.submitting : p.review.submit}</button>}
              </div>
            </ReadOnlyContext.Provider>)}
          </div>
        </main>
      </div>
    </div>
  )
}
