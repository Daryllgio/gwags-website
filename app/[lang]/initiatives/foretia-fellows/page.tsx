'use client'
import { useState } from 'react'
import Link from '@/components/LocaleLink'
import Image from 'next/image'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'

const NAVY = '#0A1128'

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ transition: 'transform 0.25s ease', transform: open ? 'rotate(180deg)' : 'rotate(0deg)', flexShrink: 0 }}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function Accordion({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div className="rp-accordion">
      <button
        className="rp-accordion-trigger"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: '26px 0', border: 'none', background: 'none',
          cursor: 'pointer', textAlign: 'left',
        }}
      >
        <h3 className="ip-section-body rp-accordion-title" style={{ color: NAVY, fontWeight: 700, margin: 0, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {title}
        </h3>
        <ChevronIcon open={open} />
      </button>
      {open && (
        <div className="rp-accordion-body ip-section-body" style={{ paddingBottom: '28px', lineHeight: 1.8 }}>
          {children}
        </div>
      )}
    </div>
  )
}

export default function ResearchProgramPage() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].researchProgramPage

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      {/* HERO — matches InitiativePage hero structure */}
      <section className="ip-hero">
        <div className="ip-hero-inner">
          <div className="ip-hero-text">
            <h1 className="ip-hero-name">{p.hero.name}</h1>
            <span className="ip-hero-goal-label">{t[lang].common.goalLabel}</span>
            <p className="ip-hero-goal">{p.hero.goal}</p>
          </div>
          <div className="ip-hero-img-wrap">
            <Image src="/images/research/hero.jpg" alt={p.hero.name} fill priority style={{ objectFit: 'cover', objectPosition: '62% 40%' }} />
          </div>
        </div>
      </section>

      {/* TWO-COLUMN LAYOUT: HHMI-style */}
      <div className="rp-layout">

        {/* LEFT COLUMN: main content */}
        <div className="rp-main">

          {/* Intro text */}
          <div className="rp-intro">
            {p.intro.map((para: string, i: number) => (
              <p key={i} className="ip-section-body" style={{ margin: i > 0 ? '16px 0 0' : 0 }}>{para}</p>
            ))}
          </div>

          {/* Divider */}
          <hr style={{ border: 'none', borderTop: '1px solid rgba(10,17,40,0.1)', margin: '36px 0' }} />

          {/* Grey details panel (HHMI-style) */}
          <div className="rp-panel">
          <h2 className="rp-panel-heading" style={{ color: NAVY, fontWeight: 700, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
            {p.detailsHeading}
          </h2>

          {/* Accordion sections */}
          <div className="rp-panel-list">
            <div className="rp-row">
              <Accordion title={p.accordions.eligibility.title}>
                <ul className="rp-detail-list">
                  {p.accordions.eligibility.items.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </Accordion>
            </div>

            <div className="rp-row">
            <Accordion title={p.accordions.offers.title}>
              <ul className="rp-detail-list">
                {p.accordions.offers.items.map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </Accordion>
            </div>

            <div className="rp-row">
              <Accordion title={p.accordions.funding.title}>
                <ul className="rp-detail-list">
                  {p.accordions.funding.items.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </Accordion>
            </div>

            <div className="rp-row">
              <Accordion title={p.accordions.ambassador.title}>
                <p style={{ margin: '0 0 12px' }}>{p.accordions.ambassador.text}</p>
                <ul className="rp-detail-list">
                  {p.accordions.ambassador.items.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </Accordion>
            </div>

            <div className="rp-row">
              <Accordion title={p.accordions.selection.title}>
                <p style={{ margin: '0 0 12px' }}>{p.accordions.selection.text}</p>
                <ul className="rp-detail-list">
                  {p.accordions.selection.items.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </Accordion>
            </div>

            <div className="rp-row">
              <Accordion title={p.accordions.moreInfo.title}>
                {p.accordions.moreInfo.text.map((para: string, i: number) => (
                  <p key={i} style={{ margin: i > 0 ? '12px 0 0' : 0 }}>
                    {/* [[text]] marks the link to the FAQ page. */}
                    {para.split(/\[\[(.+?)\]\]/g).map((part, k) => k % 2
                      ? <Link key={k} href="/initiatives/foretia-fellows/faq" style={{ color: NAVY, fontWeight: 500, textDecoration: 'underline' }}>{part}</Link>
                      : part)}
                  </p>
                ))}
                <p style={{ margin: '16px 0 0' }}>
                  {p.contactPrefix}
                  <a href="mailto:programs@gwags.org" className="donate-email-link" style={{ color: NAVY, fontWeight: 500 }}>programs@gwags.org</a>
                </p>
              </Accordion>
            </div>
          </div>
          </div>

          {/* About the program's namesake (HHMI Cech Fellows style) */}
          <section className="rp-about" aria-labelledby="rp-about-heading">
            <h2 id="rp-about-heading" className="rp-about-heading">{p.about.heading}</h2>
            <div className="rp-about-row">
              <div className="rp-about-photo">
                <Image src="/images/foretia-fellows/denis-foretia.jpg" alt={p.about.photoAlt} fill sizes="168px" style={{ objectFit: 'cover', objectPosition: '50% 30%' }} />
              </div>
              <div className="rp-about-text">
                {p.about.body.map((para: string, i: number) => (
                  <p key={i} className="ip-section-body">{para}</p>
                ))}
                <Link href="/initiatives/foretia-fellows/denis-foretia" className="rp-about-link">{p.about.linkLabel}</Link>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: sticky sidebar */}
        <aside className="rp-sidebar">
          <div className="rp-sidebar-inner">

            {/* Apply CTA (the application page itself goes live when applications open) */}
            {(
              <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                <Link
                  href="/apply/foretia-fellows"
                  className="rp-apply-btn"
                  style={{
                    display: 'inline-block', background: NAVY, color: '#ffffff',
                    fontWeight: 600, fontSize: '16px', padding: '14px 40px', borderRadius: '6px',
                    textDecoration: 'none',
                  }}
                >
                  {p.sidebar.applyNow}
                </Link>
                <p className="ip-section-body" style={{ margin: '20px 0 0', color: '#1a1a1a', textAlign: 'center' }}>
                  <strong style={{ color: NAVY }}>{p.sidebar.dates[1].label}</strong> {p.sidebar.dates[1].value}
                </p>
              </div>
            )}

            {/* Program Snapshot */}
            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.snapshotHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body" style={{ margin: 0 }}>
                {p.sidebar.snapshot.map((item: { label: string; value: string }, i: number) => (
                  <li key={i}>
                    <strong>{item.label}</strong> {item.value}
                  </li>
                ))}
              </ul>
            </div>

            {/* Key Dates */}
            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.datesHeading}</h4>
              <ul className="rp-sidebar-list rp-dates-list ip-section-body" style={{ margin: 0 }}>
                {p.sidebar.dates.map((item: { label: string; value: string }, i: number) => (
                  <li key={i}>
                    <strong>{item.label}</strong> {item.value}
                  </li>
                ))}
              </ul>
            </div>

            {/* Applicant Resources */}
            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.resourcesHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body">
                <li>
                  <Link href="/initiatives/foretia-fellows/faq" style={{ color: NAVY, fontWeight: 500, textDecoration: 'underline' }}>
                    {p.sidebar.faqLink}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </div>

      <Footer lang={lang} />
    </main>
  )
}
