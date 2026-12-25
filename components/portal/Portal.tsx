'use client'
/* Shared building blocks for the gated application portals (Research, Scholars,
   Network). Each program page owns its own steps and data; these components
   own the look and the sign-in flow so every portal behaves the same way. */
import Link from '@/components/LocaleLink'
import { createContext, useContext, useEffect, useState } from 'react'
import { localizeError } from '@/lib/portal/errors'

export const NAVY = '#0A1128'

export type GateLabels = {
  title: string; intro: string; emailLabel: string; sendCode: string; sending: string
  codeIntro: string; codeLabel: string; verify: string; verifying: string; resend: string
  resendIn: string; changeEmail: string; checkSpam: string; savedNotice: string
}

/* ── Header ──────────────────────────────────────────────────────────
   The brand is plain text, not a link: nothing in the portal sends the
   applicant back to the public site except signing out via Save Draft. */
export function PortalHeader({ lang, toggleLang, email, portalTitle }: { lang: string; toggleLang: () => void; email?: string; portalTitle: string }) {
  return (
    <header className="arc-header">
      <div className="arc-header-brand">
        <span className="arc-header-logo">Gwags</span>
        <span className="arc-header-sep">|</span>
        <span className="arc-header-title">{portalTitle}</span>
      </div>
      <div className="arc-header-right">
        <button className="arc-lang-btn" onClick={toggleLang}>{lang === 'en' ? 'FR' : 'EN'}</button>
        {email && <span className="arc-header-email">{email}</span>}
      </div>
    </header>
  )
}

export function GatePage({ lang, toggleLang, portalTitle, children }: { lang: string; toggleLang: () => void; portalTitle: string; children: React.ReactNode }) {
  return (
    <div className="arc-shell">
      <PortalHeader lang={lang} toggleLang={toggleLang} portalTitle={portalTitle} />
      <div className="arc-gate-wrap">{children}</div>
    </div>
  )
}

/* ── Email + one-time code sign-in ─────────────────────────────────── */
export function PortalGate({ apiBase, lang, labels, errorText, notice, onVerified }: {
  apiBase: string; lang: string; labels: GateLabels; errorText: string; notice?: boolean; onVerified: () => Promise<void> | void
}) {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => { if (cooldown <= 0) return; const id = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(id) }, [cooldown])

  async function sendCode() {
    setError(''); setBusy(true)
    try {
      const res = await fetch(`${apiBase}/code`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), lang, honeypot: '' }) })
      const j = await res.json().catch(() => ({}))
      if (res.ok) { setStep('code'); setCooldown(45) } else { setError(localizeError(j.error, lang, errorText)); if (j.retryAfter) setCooldown(j.retryAfter) }
    } catch { setError(errorText) } finally { setBusy(false) }
  }
  async function verify() {
    setError(''); setBusy(true)
    try {
      const res = await fetch(`${apiBase}/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), code: code.trim() }) })
      const j = await res.json().catch(() => ({}))
      if (res.ok) await onVerified(); else setError(localizeError(j.error, lang, errorText))
    } catch { setError(errorText) } finally { setBusy(false) }
  }

  return (<>
    {notice && step === 'email' && <p className="arc-gate-notice" role="status">{labels.savedNotice}</p>}
    <div className="arc-gate-card">
      <h2 className="arc-gate-heading">{labels.title}</h2>
      <p className="arc-gate-sub">{step === 'email' ? labels.intro : `${labels.codeIntro} ${email}.`}</p>
      {step === 'email' ? (<>
        <label className="arc-label">{labels.emailLabel} <span className="arc-req">*</span></label>
        <input className="arc-input" type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && email.trim() && !busy) void sendCode() }} />
        {error && <p className="arc-error">{error}</p>}
        <button className="arc-btn-primary" disabled={busy || !email.trim()} onClick={sendCode}>{busy ? labels.sending : labels.sendCode}</button>
      </>) : (<>
        <label className="arc-label">{labels.codeLabel} <span className="arc-req">*</span></label>
        <input className="arc-input arc-code-input" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && code.length === 6 && !busy) void verify() }} />
        {error && <p className="arc-error">{error}</p>}
        <button className="arc-btn-primary" disabled={busy || code.length !== 6} onClick={verify}>{busy ? labels.verifying : labels.verify}</button>
        <div className="arc-gate-links">
          <button className="arc-text-btn" disabled={cooldown > 0 || busy} onClick={sendCode}>{cooldown > 0 ? `${labels.resendIn} ${cooldown}s` : labels.resend}</button>
          <button className="arc-text-btn" onClick={() => { setStep('email'); setCode(''); setError('') }}>{labels.changeEmail}</button>
        </div>
        <p className="arc-hint">{labels.checkSpam}</p>
      </>)}
    </div>
  </>)
}

/* ── Step navigation ───────────────────────────────────────────────── */
export function PortalSidebar({ programName, steps, currentStep, active, onSelect, resourcesLabel, resources, attention = [] }: {
  programName: string; steps: string[]; currentStep: number; active: number; onSelect: (i: number) => void
  resourcesLabel: string; resources: { label: string; href: string }[]
  /** Steps the applicant has passed that still have a required item missing. */
  attention?: number[]
}) {
  return (
    <aside className="arc-sidebar">
      <div className="arc-sidebar-program">{programName}</div>
      <nav className="arc-sidebar-nav">
        {steps.map((label, i) => {
          const open = i <= currentStep
          const needs = attention.includes(i)
          const done = i < currentStep && !needs
          const isCurrent = active === i
          return (
            <button key={i} className={`arc-sidebar-step ${isCurrent ? 'arc-sidebar-step-active' : ''} ${!open ? 'arc-sidebar-step-locked' : ''}`} disabled={!open} onClick={() => { if (open) onSelect(i) }}>
              <span className="arc-sidebar-label">{label}</span>
              <span className="arc-sidebar-icon">{done ? <CheckIcon /> : needs ? <AlertIcon /> : open ? <CircleIcon active={isCurrent} /> : <LockIcon />}</span>
            </button>
          )
        })}
      </nav>
      {resources.length > 0 && (
        <div className="arc-sidebar-bottom">
          <span className="arc-sidebar-res-heading">{resourcesLabel}</span>
          {/* New tab, so reading the program page never leaves the application. */}
          {resources.map(r => <Link key={r.href} href={r.href} target="_blank" rel="noopener noreferrer" className="arc-sidebar-res-link">{r.label}</Link>)}
        </div>
      )}
    </aside>
  )
}

/* Phones and small tablets hide the sidebar; this row of steps replaces it. */
export function MobileSteps({ steps, currentStep, active, onSelect, stepWord, ofWord }: {
  steps: string[]; currentStep: number; active: number; onSelect: (i: number) => void; stepWord: string; ofWord: string
}) {
  return (
    <div className="arc-mobile-steps">
      <p className="arc-mobile-steps-count">{stepWord} {active + 1} {ofWord} {steps.length}</p>
      <div className="arc-mobile-steps-row">
        {steps.map((label, i) => {
          const open = i <= currentStep
          return (
            <button key={i} disabled={!open} onClick={() => { if (open) onSelect(i) }}
              className={`arc-mobile-step ${active === i ? 'arc-mobile-step-active' : ''} ${i < currentStep ? 'arc-mobile-step-done' : ''}`}>
              {i < currentStep && <CheckIcon size={13} />}{label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ── "Stay connected" block on the submitted screen (both programs) ── */
const SOCIALS = { instagram: 'https://www.instagram.com/gwags_org/', linkedin: 'https://www.linkedin.com/company/gwags-foundation/' }
export function StayConnected({ copy, program }: { copy: { heading: string; body: { scholars: string; fellows: string }; questions: string }; program: 'scholars' | 'fellows' }) {
  return (
    <div className="arc-social">
      <h2 className="arc-social-heading">{copy.heading}</h2>
      <p className="arc-social-body">{copy.body[program]}</p>
      <div className="arc-social-icons">
        <a href={SOCIALS.instagram} target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="Instagram">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
          </svg>
        </a>
        <a href={SOCIALS.linkedin} target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="LinkedIn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" /><rect x="2" y="9" width="4" height="12" /><circle cx="4" cy="4" r="2" />
          </svg>
        </a>
      </div>
      <p className="arc-social-questions">{copy.questions}<a href="mailto:programs@gwags.org">programs@gwags.org</a>.</p>
    </div>
  )
}

/* ── Fields and headings ───────────────────────────────────────────── */
export function SectionHeading({ children, id }: { children: React.ReactNode; id?: string }) { return <h2 className="arc-section-heading" id={id}>{children}</h2> }
export function Req() { return <span className="arc-req">*</span> }
export function ArcField({ label, req, error, children }: { label: string; req?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div className="arc-field">
      <label className="arc-label">{label} {req && <Req />}</label>
      {children}
      {error && <p className="arc-field-error">{error}</p>}
    </div>
  )
}

/* ── Review page ───────────────────────────────────────────────────── */
/** True while a submitted application is being viewed: nothing can be edited. */
export const ReadOnlyContext = createContext(false)

export function ReviewBlock({ title, editLabel, onEdit, children }: { title: string; editLabel: string; onEdit: () => void; children: React.ReactNode }) {
  const readOnly = useContext(ReadOnlyContext)
  return (
    <section className="arc-rv-block">
      <div className="arc-rv-head"><h2 className="arc-section-heading" style={{ margin: 0 }}>{title}</h2>{!readOnly && <button className="arc-text-btn" onClick={onEdit}>{editLabel}</button>}</div>
      {children}
    </section>
  )
}
export function ReviewRow({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="arc-rv-row"><dt>{k}</dt><dd>{v}</dd></div>
}

/* Long answers show the first PREVIEW_WORDS words with a See more / See less toggle. */
const PREVIEW_WORDS = 60
export function ExpandableText({ text, empty, moreLabel, lessLabel }: { text?: string; empty: string; moreLabel: string; lessLabel: string }) {
  const [open, setOpen] = useState(false)
  const value = (text ?? '').trim()
  if (!value) return <p className="arc-rv-text">{empty}</p>
  const words = value.split(/\s+/)
  const long = words.length > PREVIEW_WORDS
  return (
    <div>
      <p className="arc-rv-text">{!long || open ? value : `${words.slice(0, PREVIEW_WORDS).join(' ')}…`}</p>
      {long && <button className="arc-text-btn arc-rv-toggle" onClick={() => setOpen(o => !o)}>{open ? lessLabel : moreLabel}</button>}
    </div>
  )
}

/* ── Icons ─────────────────────────────────────────────────────────── */
export function CheckIcon({ size = 18 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#2d7a2d" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12l5 5L19 7" /></svg> }
export function CircleIcon({ active }: { active?: boolean }) { return <svg width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke={active ? NAVY : '#ccc'} strokeWidth="2" />{active && <circle cx="12" cy="12" r="4" fill={NAVY} />}</svg> }
/* A step the applicant passed with a required item still missing. Amber, not
   red: nothing is wrong yet, but it has to be resolved before submitting. */
export function AlertIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b7791f" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><path d="M12 8v4.5" /><circle cx="12" cy="16" r="0.9" fill="#b7791f" stroke="none" /></svg> }
export function LockIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2" strokeLinecap="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg> }

/* ── Whole portal page (Scholars, Network) ─────────────────────────────
   Wraps a usePortal() state object: sign-in gate, header, step navigation,
   bottom buttons, review errors and the submitted screen. The page passes the
   current step's fields as children. */
type PortalLike = ReturnType<typeof import('./usePortal').usePortal>
type PortalCopy = {
  title: string; resources: string; returnToProgram: string; viewApplication: string; yourApplication: string; backToConfirmation: string; step: string; of: string; incomplete: string
  stayConnected: { heading: string; body: { scholars: string; fellows: string }; questions: string }
  transcriptMissing: string
  gate: GateLabels
  nav: { saveDraft: string; saveContinue: string; saveEligibility: string; saveReturn: string }
  review: { submit: string; submitting: string; success: string; successBody: string; error: string; incompleteHeading: string; incompleteHeadingOne: string }
}
export function PortalFrame({ P, lang, toggleLang, copy, programName, stepLabels, resources, gateStepLabel, attention, children }: {
  P: PortalLike; lang: string; toggleLang: () => void; copy: PortalCopy; programName: string
  stepLabels: string[]; resources: { label: string; href: string }[]; gateStepLabel?: boolean
  /** Steps the applicant has passed that still have a required item missing. */
  attention?: number[]; children: React.ReactNode
}) {
  const [viewing, setViewing] = useState(false)
  if (P.phase === 'loading') return <GatePage lang={lang} toggleLang={toggleLang} portalTitle={copy.title}>{null}</GatePage>
  if (P.phase === 'gate') return (
    <GatePage lang={lang} toggleLang={toggleLang} portalTitle={copy.title}>
      <PortalGate apiBase={P.api} lang={lang} labels={copy.gate} errorText={copy.review.error} notice={P.signedOut} onVerified={P.afterVerify} />
    </GatePage>
  )
  const currentStep = P.draft?.currentStep ?? 0
  const onReview = P.active === P.reviewIdx
  return (
    <div className="arc-shell">
      <PortalHeader lang={lang} toggleLang={toggleLang} email={P.draft?.email} portalTitle={copy.title} />
      <div className="arc-body">
        {/* Once submitted there is nothing left to navigate, so the sidebar goes. */}
        {!P.submitted && <PortalSidebar programName={programName} steps={stepLabels} currentStep={currentStep} active={P.active}
          onSelect={P.select} resourcesLabel={copy.resources} resources={resources} attention={attention} />}
        <main className="arc-main">
          <div className="arc-gradient-top" />
          <div className="arc-content">
            {P.submitted && !viewing ? (<>
              <div className="arc-submitted">
                <h1 className="arc-page-title">{copy.review.success}</h1>
                <p className="arc-body-text">{copy.review.successBody.replace('{program}', programName)}</p>
                {resources[0] && <Link href={resources[0].href} className="arc-btn-continue arc-return-btn">{copy.returnToProgram}</Link>}
                <button className="arc-text-btn arc-fx-link arc-view-btn" onClick={() => { P.select(P.reviewIdx); setViewing(true) }}>{copy.viewApplication}</button>
                <StayConnected copy={copy.stayConnected} program="scholars" />
              </div>
            </>) : P.submitted ? (<ReadOnlyContext.Provider value>
              <h1 className="arc-page-title">{copy.yourApplication}</h1>
              {children}
              <div className="arc-actions">
                <button className="arc-btn-continue" onClick={() => setViewing(false)}>{copy.backToConfirmation}</button>
              </div>
            </ReadOnlyContext.Provider>) : (<>
              <MobileSteps steps={stepLabels} currentStep={currentStep} active={P.active} onSelect={P.select} stepWord={copy.step} ofWord={copy.of} />
              {children}
              {onReview && P.submitErrors.length > 0 && (
                <div className="arc-error-box">
                  <p style={{ margin: '0 0 8px', fontWeight: 600 }}>{P.submitErrors.length === 1 ? copy.review.incompleteHeadingOne : copy.review.incompleteHeading}</p>
                  <ul>{P.submitErrors.map(e => (
                    <li key={e.step}>{stepLabels[P.steps.indexOf(e.step)] ?? e.step}: {e.errors.every(x => x.field === 'transcript') ? copy.transcriptMissing : copy.incomplete}</li>
                  ))}</ul>
                </div>
              )}
              {P.general && <p className="arc-error" style={{ marginTop: 16 }}>{P.general}</p>}
              <div className="arc-actions">
                {!onReview && <button className="arc-btn-draft" disabled={P.busy} onClick={() => P.save(false)}>{copy.nav.saveDraft}</button>}
                {!onReview && <button className="arc-btn-continue" disabled={P.busy} onClick={() => P.save(true)}>
                  {P.fromReview ? copy.nav.saveReturn : gateStepLabel && P.active === 0 ? copy.nav.saveEligibility : copy.nav.saveContinue}
                </button>}
                {onReview && <button className="arc-btn-continue" disabled={P.submitting} onClick={P.submit}>{P.submitting ? copy.review.submitting : copy.review.submit}</button>}
              </div>
            </>)}
          </div>
        </main>
      </div>
    </div>
  )
}
