'use client'
import { useEffect, useRef, useState } from 'react'
import { localizeError } from '@/lib/portal/errors'
import { langSwitch } from '@/lib/useLang'
import { hasActiveVisit, markActiveVisit, useEndVisitOnLeave } from '@/lib/applyVisit'
import { PROGRAM_STEPS, STEP_KEYS, type FieldError, type PortalAnswers, type PortalProgram } from '@/lib/portal/programs'

type Draft = { email: string; currentStep: number; status: string; referenceId?: string }

/* Switching EN/FR changes the URL, which remounts the page. This cache keeps
   the portal's state across that remount so the switch is instant: no loading
   screen, no fresh fetch, and answers typed but not yet saved are kept. */
type Snapshot = { phase: 'gate' | 'app'; signedOut: boolean; draft: Draft | null; answers: PortalAnswers; active: number; fromReview: boolean }
const cache: Partial<Record<PortalProgram, Snapshot>> = {}

/* All the moving parts of a portal page that don't depend on the program:
   loading the draft, saving a step, signing out on Save Draft, returning to
   Review after an edit, uploads, and the final submit. The page only renders
   fields and reads/writes `answers`. */
export function usePortal(program: PortalProgram, opts: { message: (e: FieldError) => string; errorText: string; lang: string }) {
  const api = `/api/portal/${program}`
  const steps = PROGRAM_STEPS[program]
  const reviewIdx = steps.length

  // Only reuse state when this mount comes from a language switch.
  const cached = Date.now() - langSwitch.at < 5000 ? cache[program] : undefined
  const [phase, setPhase] = useState<'loading' | 'gate' | 'app'>(cached?.phase ?? 'loading')
  const [signedOut, setSignedOut] = useState(cached?.signedOut ?? false)
  const [draft, setDraft] = useState<Draft | null>(cached?.draft ?? null)
  const [answers, setAnswers] = useState<PortalAnswers>(cached?.answers ?? {})
  const [active, setActive] = useState(cached?.active ?? 0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [ineligible, setIneligible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fromReview, setFromReview] = useState(cached?.fromReview ?? false)
  // Set when a Review "Edit" link points at a section inside a step; the scroll
  // happens after that step has rendered.
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitErrors, setSubmitErrors] = useState<{ step: string; errors: FieldError[] }[]>([])
  const [general, setGeneral] = useState('')
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const submittingRef = useRef(false)
  const err = (m?: string) => localizeError(m, opts.lang, opts.errorText)

  useEndVisitOnLeave(program)
  useEffect(() => { if (!cached) void load(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === 'loading') return
    cache[program] = { phase, signedOut, draft, answers, active, fromReview }
  }, [program, phase, signedOut, draft, answers, active, fromReview])

  useEffect(() => {
    if (!pendingAnchor) return
    const el = document.getElementById(pendingAnchor)
    // 'instant' because the site scrolls smoothly: an animated jump here would
    // fight the jump to the top of the step.
    if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' })
    setPendingAnchor(null)
  }, [pendingAnchor, active])

  async function load(initial = false) {
    try {
      // A fresh visit never resumes silently: drop any leftover session and ask for the code.
      if (initial && !hasActiveVisit(program)) {
        await fetch(`${api}/logout`, { method: 'POST' }).catch(() => {})
        setPhase('gate'); return
      }
      const res = await fetch(`${api}/draft`)
      if (!res.ok) { if (initial) setPhase('gate'); return }
      const d = await res.json()
      setDraft({ email: d.email, currentStep: d.currentStep, status: d.status, referenceId: d.referenceId })
      setAnswers(d.answers ?? {})
      setActive(Math.min(d.currentStep, reviewIdx))
      setPhase('app')
    } catch { if (initial) setPhase('gate') }
  }

  function setPart<K extends keyof PortalAnswers>(key: K, patch: Partial<NonNullable<PortalAnswers[K]>>) {
    setAnswers(a => ({ ...a, [key]: { ...(a[key] as object ?? {}), ...patch } }))
  }

  function goTo(i: number, anchor?: string) {
    setErrors({}); setGeneral(''); setIneligible(false); setSubmitErrors([]); setActive(i)
    if (!anchor) window.scrollTo(0, 0)
    setPendingAnchor(anchor ?? null)
  }
  function select(i: number) { setFromReview(false); goTo(i) }
  function edit(i: number, anchor?: string) { setFromReview(true); goTo(i, anchor) }

  async function signOut() {
    await fetch(`${api}/logout`, { method: 'POST' }).catch(() => {})
    setDraft(null); setAnswers({}); setActive(0); setFromReview(false); setErrors({}); setSignedOut(true); setPhase('gate')
    window.scrollTo(0, 0)
  }

  function showErrors(list: FieldError[]) {
    const map: Record<string, string> = {}
    let inel = false
    for (const e of list) { if (e.kind === 'ineligible') inel = true; else map[e.field] = opts.message(e) }
    setErrors(map); setIneligible(inel)
  }

  async function save(advance: boolean) {
    const step = steps[active]
    if (!step || !draft) return
    setBusy(true); setErrors({}); setGeneral(''); setIneligible(false)
    try {
      const res = await fetch(`${api}/draft`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step, data: answers[STEP_KEYS[program][step]] ?? {}, advance }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setGeneral(err(j.error)); return }
      if (!advance) { await signOut(); return }  // Save Draft
      setDraft(d => d ? { ...d, currentStep: j.currentStep ?? d.currentStep } : d)
      if (!j.ok) { showErrors(j.errors ?? []); return }
      if (fromReview) { setFromReview(false); goTo(reviewIdx) } else goTo(active + 1)
    } catch { setGeneral(opts.errorText) } finally { setBusy(false) }
  }

  async function upload(field: string, file: File | null) {
    if (!file) return
    setErrors(e => { const n = { ...e }; delete n[field]; return n })
    const fd = new FormData(); fd.append('field', field); fd.append('file', file)
    try {
      const res = await fetch(`${api}/upload`, { method: 'POST', body: fd })
      const j = await res.json().catch(() => ({}))
      // A successful upload can resolve a step named in the submit error box.
      if (res.ok) { setSubmitErrors([]); setAnswers(a => ({ ...a, files: { ...(a.files ?? {}), [field]: { originalFilename: j.originalFilename || file.name } } } as PortalAnswers)) }
      else setErrors(e => ({ ...e, [field]: err(j.error) }))
    } catch { setErrors(e => ({ ...e, [field]: opts.errorText })) }
  }

  async function submit() {
    if (submittingRef.current) return
    submittingRef.current = true; setSubmitting(true); setSubmitErrors([]); setGeneral('')
    try {
      const res = await fetch(`${api}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotencyKey, lang: opts.lang }) })
      const j = await res.json().catch(() => ({}))
      if (res.ok) setDraft(d => d ? { ...d, status: 'submitted', referenceId: j.referenceId } : d)
      else if (j.incomplete) setSubmitErrors(j.incomplete)
      else setGeneral(err(j.error))
    } catch { setGeneral(opts.errorText) } finally { setSubmitting(false); submittingRef.current = false }
  }

  return {
    api, steps, reviewIdx, phase, signedOut, draft, answers, setPart, active, errors, ineligible, general,
    busy, fromReview, submitting, submitErrors, submitted: draft?.status === 'submitted',
    load: () => load(), afterVerify: () => { markActiveVisit(program); setSignedOut(false); return load() },
    select, edit, save, upload, submit,
  }
}
