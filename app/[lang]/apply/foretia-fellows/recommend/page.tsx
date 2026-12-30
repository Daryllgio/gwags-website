'use client'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'
import FileUploadField from '@/components/FileUploadField'
import { PortalHeader } from '@/components/portal/Portal'
import { localizeError } from '@/lib/portal/errors'

const ACCEPT = '.pdf,.doc,.docx'
const MAX_FILE = 5 * 1024 * 1024

/* Recommender-only page: no site navigation or footer, same frame as the
   application portal. The emailed link's token is the only credential. */
function RecommendInner() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].researchRecommendPage
  const token = useSearchParams().get('token') ?? ''

  const [state, setState] = useState<'loading' | 'ok' | 'invalid' | 'done'>('loading')
  const [recName, setRecName] = useState('')
  const [applicantName, setApplicantName] = useState('')
  const [already, setAlready] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token) { setState('invalid'); return }
    ;(async () => {
      try {
        const res = await fetch(`/api/apply/research/recommend?token=${encodeURIComponent(token)}`)
        const j = await res.json().catch(() => ({}))
        if (res.ok) { setRecName(j.firstName || ''); setApplicantName(j.applicantName || ''); setAlready(j.status === 'submitted'); setState('ok') }
        else setState('invalid')
      } catch { setState('invalid') }
    })()
  }, [token])

  async function upload() {
    if (!file) return
    setBusy(true); setError('')
    const fd = new FormData(); fd.append('token', token); fd.append('letter', file); fd.append('lang', lang)
    try {
      const res = await fetch('/api/apply/research/recommend', { method: 'POST', body: fd })
      if (res.ok) setState('done')
      else { const j = await res.json().catch(() => ({})); setError(localizeError(j.error, lang, p.error)) }
    } catch { setError(p.error) } finally { setBusy(false) }
  }

  return (
    <div className="arc-shell">
      <PortalHeader lang={lang} toggleLang={toggleLang} portalTitle={p.portalTitle} />
      <div className="arc-gate-wrap">
        <div className="arc-gate-card arc-rec-card">
          <p className="arc-rec-program">{p.program}</p>
          <h1 className="arc-gate-heading">{p.heading}</h1>
          {state === 'loading' && <p className="arc-gate-sub">{p.loading}</p>}
          {state === 'invalid' && <p className="arc-error" style={{ fontSize: 15 }}>{p.invalid}</p>}
          {state === 'done' && <p className="arc-gate-notice" style={{ margin: 0 }}>{p.submitted}</p>}
          {state === 'ok' && (<>
            {applicantName && <p className="arc-rec-applicant"><span>{p.forApplicant}</span>{applicantName}</p>}
            <p className="arc-gate-sub">{p.greeting}{recName ? ` ${recName}` : ''}. {p.intro}</p>
            {already && <p className="arc-status-pending" style={{ margin: 0 }}>{p.alreadyNote}</p>}
            <FileUploadField file={null} onChange={setFile} accept={ACCEPT} formatsLabel="PDF, DOC, DOCX" maxSizeBytes={MAX_FILE} maxSizeLabel={lang === 'fr' ? '5 Mo' : '5MB'} chooseLabel={file || already ? (lang === 'fr' ? 'Remplacer le fichier' : 'Replace file') : (lang === 'fr' ? 'Choisir un fichier' : 'Choose a file')} removeLabel={lang === 'fr' ? 'Retirer' : 'Remove'} invalidTypeError={lang === 'fr' ? 'Type de fichier non autorisé.' : 'File type not permitted.'} tooLargeError={lang === 'fr' ? 'Le fichier dépasse 5 Mo.' : 'File exceeds 5MB.'} />
            {file && <p className="arc-uploaded">{'✓'} {file.name}</p>}
            {error && <p className="arc-error">{error}</p>}
            <button className="arc-btn-primary" disabled={busy || !file} onClick={upload}>{busy ? p.submitting : p.submit}</button>
          </>)}
        </div>
      </div>
    </div>
  )
}

export default function RecommendPage() {
  return <Suspense fallback={null}><RecommendInner /></Suspense>
}
