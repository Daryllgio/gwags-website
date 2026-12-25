'use client'
import { useEffect } from 'react'
import type { Lang } from '@/lib/translations'
import { t } from '@/lib/translations'

const SOCIALS = { instagram: 'https://www.instagram.com/gwags_org/', linkedin: 'https://www.linkedin.com/company/gwags-foundation/' }

/* Confirmation shown in place of a site form (contact, partner, volunteer,
   network, Mbal Lekeaka Fund) once it is submitted. Same classes as the
   portals' "Application received" screen: title, a short message on what
   happens next, then the "Stay connected" block used on the
   application portals (.arc-social styles). The "Questions?" line shows only
   when an email is passed (program forms). */
export default function FormConfirmation({ lang, title, body, email }: { lang: Lang; title: string; body: string; email?: string }) {
  const c = t[lang].common.formConfirmation
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }, [])
  return (
    <div className="arc-submitted fc">
      <h1 className="arc-page-title">{title}</h1>
      <p className="arc-body-text">{body}</p>
      <div className="arc-social">
        <h2 className="arc-social-heading">{c.heading}</h2>
        <p className="arc-social-body">{c.body}</p>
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
        {email && <p className="arc-social-questions">{c.questions}<a href={`mailto:${email}`}>{email}</a>.</p>}
      </div>
    </div>
  )
}
