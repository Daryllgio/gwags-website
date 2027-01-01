'use client'
import { useState } from 'react'
import Link from '@/components/LocaleLink'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { HeroSection, Divider, CarouselSection } from '@/components/InitiativePage'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'

const NAVY = '#0A1128'
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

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

function Accordion({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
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
        <h3 className="ip-section-body rp-accordion-title" style={{ color: NAVY, fontWeight: 700, margin: 0, fontFamily: SANS, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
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

type PanelAccordion = { title: string; text?: string; items?: string[] }

/* **text** is bold. [[FAQ A4]] links to question A4 of the FAQ and opens it;
   [[any other text]] links to the FAQ page itself. */
function rich(text: string) {
  return text.split(/(\*\*.+?\*\*|\[\[.+?\]\])/g).map((part, k) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={k}>{part.slice(2, -2)}</strong>
    if (part.startsWith('[[') && part.endsWith(']]')) {
      const label = part.slice(2, -2)
      const key = label.match(/^(?:FAQ )?([A-H]\d+)$/)?.[1]
      const href = key ? `/initiatives/scholars/faq#faq-${key}` : '/initiatives/scholars/faq'
      return <Link key={k} href={href} style={{ color: NAVY, fontWeight: 500, textDecoration: 'underline' }}>{label}</Link>
    }
    return part
  })
}
type SidebarItem = { label: string; value: string }

export default function ScholarsPageClient({ applicationOpen }: { applicationOpen: boolean }) {
  const [lang, toggleLang] = useLang()
  const page = t[lang].scholarsPage
  const p = t[lang].scholarsPanel

  return (
    <main style={{ background: '#ffffff', fontFamily: SANS }}>
      <Nav lang={lang} onToggleLang={toggleLang} />
      <HeroSection hero={page.hero} lang={lang} />

      <div className="rp-layout">
        {/* LEFT COLUMN */}
        <div className="rp-main">
          <div className="rp-intro">
            {p.intro.map((para: string, i: number) => (
              <p key={i} className="ip-section-body" style={{ margin: i > 0 ? '16px 0 0' : 0 }}>{para}</p>
            ))}
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid rgba(10,17,40,0.1)', margin: '36px 0' }} />

          <div className="rp-panel">
            <h2 className="rp-panel-heading" style={{ color: NAVY, fontWeight: 700, fontFamily: SANS }}>
              {p.detailsHeading}
            </h2>
            <div className="rp-panel-list">
              {p.accordions.map((a: PanelAccordion, i: number) => (
                <div className="rp-row" key={i}>
                  <Accordion title={a.title}>
                    {a.text && <p style={{ margin: a.items?.length ? '0 0 12px' : 0 }}>{rich(a.text)}</p>}
                    {!!a.items?.length && (
                      <ul className="rp-detail-list">
                        {a.items.map((item: string, j: number) => <li key={j}>{rich(item)}</li>)}
                      </ul>
                    )}
                  </Accordion>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <aside className="rp-sidebar">
          <div className="rp-sidebar-inner">
            <div style={{ textAlign: 'center', marginBottom: '32px' }}>
              {applicationOpen ? (
                <Link
                  href="/apply/scholars"
                  className="rp-apply-btn"
                  style={{ display: 'inline-block', background: NAVY, color: '#ffffff', fontWeight: 600, fontSize: '16px', padding: '14px 40px', borderRadius: '6px', textDecoration: 'none' }}
                >
                  {p.sidebar.apply}
                </Link>
              ) : (
                <span
                  className="rp-apply-btn"
                  aria-disabled="true"
                  style={{ display: 'inline-block', background: NAVY, color: '#ffffff', fontWeight: 600, fontSize: '16px', padding: '14px 40px', borderRadius: '6px', opacity: 0.5, cursor: 'not-allowed', pointerEvents: 'none', userSelect: 'none' }}
                >
                  {p.sidebar.apply}
                </span>
              )}
              <p className="ip-section-body" style={{ margin: '20px 0 0', color: '#1a1a1a', textAlign: 'center' }}>
                <strong style={{ color: NAVY }}>{p.sidebar.closesLabel}</strong> {p.sidebar.closesValue}
              </p>
            </div>

            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.snapshotHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body" style={{ margin: 0 }}>
                {p.sidebar.snapshot.map((item: SidebarItem, i: number) => (
                  <li key={i}><strong>{item.label}</strong> {rich(item.value)}</li>
                ))}
              </ul>
            </div>

            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.datesHeading}</h4>
              <ul className="rp-sidebar-list rp-dates-list ip-section-body" style={{ margin: 0 }}>
                {p.sidebar.dates.map((item: SidebarItem, i: number) => (
                  <li key={i}><strong>{item.label}</strong> {item.value}</li>
                ))}
              </ul>
            </div>

            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.resourcesHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body">
                <li>
                  <Link href="/initiatives/scholars/faq" style={{ color: NAVY, fontWeight: 500, textDecoration: 'underline' }}>
                    {p.sidebar.faqLink}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.sidebar.contactHeading}</h4>
              <p className="ip-section-body" style={{ margin: 0, color: '#1a1a1a' }}>
                {p.sidebar.contactPrefix}
                <a href="mailto:programs@gwags.org" className="donate-email-link" style={{ color: NAVY }}>programs@gwags.org</a>.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <Divider />
      <CarouselSection carousel={page.carousel} lang={lang} />
      <Footer lang={lang} />
    </main>
  )
}
