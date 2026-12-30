'use client'
import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from '@/components/LocaleLink'
import { useLang, useLocalizePath } from '@/lib/useLang'
import { t } from '@/lib/translations'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import DonationOverlay from '@/components/DonationOverlay'

const NAVY = '#0A1128'

function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

function LinkedInIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

function HeartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  )
}

const EYEBROW_STYLE: React.CSSProperties = {
  color: NAVY,
}

function GetInvolvedContent() {
  const [lang, toggleLang] = useLang()
  const [donateOpen, setDonateOpen] = useState(false)
  // Opens the donation overlay straight on the "manage your monthly donation"
  // email-entry screen (used by the invalid-link page's "Request a New Link").
  const [donateManage, setDonateManage] = useState(false)
  const [donateFrequency, setDonateFrequency] = useState<'once' | 'monthly' | undefined>(undefined)
  const searchParams = useSearchParams()
  const router = useRouter()
  const localize = useLocalizePath()
  const actionParam = searchParams.get('action')
  const portalParam = searchParams.get('portal')
  // Only `?portal=return` is ever produced by Stripe redirecting back from a
  // real Billing Portal session (the return_url is set server-side, never by
  // the client), so it's a trustworthy signal that the donor just returned.
  const [portalReturn, setPortalReturn] = useState(false)
  const p = t[lang].getInvolvedPage

  useEffect(() => {
    if (actionParam === 'donate') {
      if (searchParams.get('frequency') === 'monthly') setDonateFrequency('monthly')
      setDonateOpen(true)
    } else if (actionParam === 'manage') {
      setDonateManage(true)
      setDonateOpen(true)
    }
  }, [actionParam])

  useEffect(() => {
    if (portalParam === 'return') {
      setPortalReturn(true)
      // Strip the param so a refresh/bookmark doesn't re-show the banner.
      router.replace(localize('/get-involved'), { scroll: false })
    }
  }, [portalParam, router, localize])

  const closeDonate = () => {
    setDonateOpen(false)
    setDonateManage(false)
    if (actionParam) {
      router.replace(localize('/get-involved'), { scroll: false })
    } else {
      window.history.replaceState(null, '', localize('/get-involved'))
    }
  }

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      <div className="gi-page-container">
        {portalReturn && (
          <div
            role="status"
            className="gi-portal-return"
            style={{
              display: 'flex', alignItems: 'flex-start', gap: '12px',
              background: '#f0f7f0', border: '1px solid rgba(45,122,45,0.25)',
              borderRadius: '8px', padding: '16px 18px', marginBottom: '32px',
              color: '#2d7a2d', fontSize: '15px', lineHeight: 1.6,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>{p.portalReturnMessage}</span>
            <button
              type="button"
              onClick={() => setPortalReturn(false)}
              aria-label={t[lang].common.close}
              style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#2d7a2d', cursor: 'pointer', fontSize: '18px', lineHeight: 1, padding: '0 2px', flexShrink: 0 }}
            >
              ×
            </button>
          </div>
        )}
        {/* SECTION 1: Hero */}
        <div className="gi-page-hero" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '150px', alignItems: 'start' }}>
          <h1 className="gi-hero-h1" style={{ color: NAVY, fontSize: '35px', fontFamily: 'var(--font-heading-serif), Georgia, serif', fontWeight: 600, lineHeight: 1.1, margin: 0, textTransform: 'uppercase' }}>
            {p.hero.heading}
          </h1>
          <p className="gi-hero-desc" style={{ color: NAVY, fontSize: '18px', lineHeight: 1.75, margin: 0, alignSelf: 'center' }}>
            {p.hero.desc}
          </p>
        </div>
        <hr className="gi-divider" style={{ borderColor: 'rgba(10,17,40,0.12)' }} />

        {/* ROW 1: Volunteer + Support */}
        <div className="gi-two-col gi-two-col-gap">
          <div>
            <p className="gi-eyebrow" style={EYEBROW_STYLE}>{p.volunteer.eyebrow}</p>
            <p className="body-text gi-body-text" style={{ color: '#4A4A4A', lineHeight: 1.85 }}>
              {p.volunteer.text}
            </p>
            <Link href="/volunteer" className="gi-link gi-cta-link" style={{ color: NAVY }}>
              {p.volunteer.cta}
            </Link>
          </div>

          <div>
            <p className="gi-eyebrow" style={EYEBROW_STYLE}>{p.support.eyebrow}</p>
            <p className="body-text gi-body-text" style={{ color: '#4A4A4A', lineHeight: 1.85 }}>
              {p.support.text}
            </p>
            <button
              onClick={() => {
                setDonateOpen(true)
                window.history.replaceState(null, '', localize('/donate'))
              }}
              className="donate-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                background: NAVY,
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '16px',
                padding: '14px 32px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <span className="donate-heart"><HeartIcon /></span>
              {p.support.donate}
            </button>
          </div>
        </div>

        <hr className="gi-divider" style={{ borderColor: 'rgba(10,17,40,0.08)' }} />

        {/* ROW 2: Contact + Partner */}
        <div className="gi-two-col gi-two-col-gap">
          <div>
            <p className="gi-eyebrow" style={EYEBROW_STYLE}>{p.contact.eyebrow}</p>
            <p className="body-text gi-body-text" style={{ color: '#4A4A4A', lineHeight: 1.85 }}>
              {p.contact.text}
            </p>
            <Link href="/contact" className="gi-link gi-cta-link" style={{ color: NAVY }}>
              {p.contact.cta}
            </Link>
          </div>

          <div>
            <p className="gi-eyebrow" style={EYEBROW_STYLE}>{p.partner.eyebrow}</p>
            <p className="body-text gi-body-text" style={{ color: '#4A4A4A', lineHeight: 1.85 }}>
              {p.partner.text}
            </p>
            <Link href="/partner" className="gi-link gi-cta-link" style={{ color: NAVY }}>
              {p.partner.cta}
            </Link>
          </div>
        </div>

        <hr className="gi-divider" style={{ borderColor: 'rgba(10,17,40,0.08)' }} />

        {/* ROW 3: Follow — constrained to one card's width, right side left empty */}
        <div className="gi-two-col">
          <div>
            <p className="gi-eyebrow" style={EYEBROW_STYLE}>{p.follow.eyebrow}</p>
            <p className="body-text gi-body-text" style={{ color: '#4A4A4A', lineHeight: 1.85 }}>
              {p.follow.text}
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <a href="https://www.instagram.com/gwags_org/" target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="Instagram">
                <InstagramIcon />
              </a>
              <a href="https://www.linkedin.com/company/gwags-foundation/" target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="LinkedIn">
                <LinkedInIcon />
              </a>
            </div>
          </div>
          <div aria-hidden="true" />
        </div>
      </div>

      <Footer lang={lang} />

      {donateOpen && <DonationOverlay lang={lang} onClose={closeDonate} initialManage={donateManage} initialFrequency={donateFrequency} />}
    </main>
  )
}

export default function GetInvolvedPage() {
  return (
    <Suspense fallback={null}>
      <GetInvolvedContent />
    </Suspense>
  )
}
