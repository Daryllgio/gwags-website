'use client'
import { useState, useEffect, useRef } from 'react'
import Link from '@/components/LocaleLink'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'

const NAVY = '#0A1128'
const SECTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" style={{ transform: open ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }}>
      <path d="M5 7.5L10 12.5L15 7.5" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* **text** is shown in bold. */
const bold = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, k) => k % 2 ? <strong key={k}>{part}</strong> : part)

/* {{A4}} becomes a link to question A4: it opens that question and scrolls to it. */
const rich = (text: string, goTo: (key: string) => void) => text.split(/\{\{([A-H]\d+)\}\}/g).map((part, k) => k % 2
  ? <a key={k} href={`#faq-${part}`} onClick={e => { e.preventDefault(); goTo(part) }} style={{ color: NAVY, textDecoration: 'underline', fontWeight: 600 }}>{part}</a>
  : <span key={k}>{bold(part)}</span>)

/* An answer is split on line breaks: lines starting with "- " are grouped
   into a bulleted list, every other line is its own paragraph. */
function answerBlocks(a: string) {
  const blocks: { type: 'p' | 'list'; lines: string[] }[] = []
  for (const line of a.split('\n')) {
    if (line.startsWith('- ')) {
      const last = blocks[blocks.length - 1]
      if (last && last.type === 'list') last.lines.push(line.slice(2))
      else blocks.push({ type: 'list', lines: [line.slice(2)] })
    } else blocks.push({ type: 'p', lines: [line] })
  }
  return blocks
}

/* Program FAQ page: hero, "Back to" link, a pinned table of contents and
   the Q&A accordions. Used by the Foretia Fellows and Gwags Scholars FAQs. */
export default function ProgramFAQ({ faq, backHref }: { faq: 'researchFAQPage' | 'scholarsFAQPage'; backHref: string }) {
  const [lang, toggleLang] = useLang()
  const p = t[lang][faq]
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({})
  const [activeSection, setActiveSection] = useState(0)
  const gridRef = useRef<HTMLDivElement>(null)
  const tocInnerRef = useRef<HTMLDivElement>(null)

  // Pin the TOC labels under the nav while the Q&A scrolls (position: fixed = no lag)
  useEffect(() => {
    const NAV_OFFSET = 96
    let mode = ''
    const apply = () => {
      const grid = gridRef.current
      const inner = tocInnerRef.current
      if (!grid || !inner) return
      const set = (m: string, st: Partial<CSSStyleDeclaration>) => {
        mode = m
        inner.style.position = st.position || 'relative'
        inner.style.top = st.top || ''
        inner.style.bottom = st.bottom || ''
        inner.style.left = st.left || ''
      }
      if (window.innerWidth <= 960) { set('mobile', { position: 'static' }); return }
      const g = grid.getBoundingClientRect()
      const h = inner.offsetHeight
      if (g.top >= NAV_OFFSET) {
        if (mode !== 'top') set('top', { position: 'relative' })
      } else if (g.bottom - h <= NAV_OFFSET) {
        if (mode !== 'bottom') set('bottom', { position: 'absolute', bottom: '0px', left: '0px' })
      } else {
        // fixed: left follows the grid's left edge, so update it every time
        mode = 'fixed'
        inner.style.position = 'fixed'
        inner.style.top = NAV_OFFSET + 'px'
        inner.style.bottom = ''
        inner.style.left = g.left + 'px'
      }
    }
    apply()
    window.addEventListener('scroll', apply, { passive: true })
    window.addEventListener('resize', apply)
    return () => {
      window.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
    }
  }, [openItems])

  const toggle = (key: string) => {
    setOpenItems(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const goTo = (key: string) => {
    setOpenItems(prev => ({ ...prev, [key]: true }))
    requestAnimationFrame(() => document.getElementById(`faq-${key}`)?.scrollIntoView({ block: 'start' }))
  }

  // A link such as /initiatives/scholars/faq#faq-A4 opens that question on arrival.
  useEffect(() => {
    const m = window.location.hash.match(/^#faq-([A-H]\d+)$/)
    if (m) goTo(m[1])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Track which section is in view
  useEffect(() => {
    const sectionIds = p.sections.map((_: unknown, i: number) => `section-${SECTION_LETTERS[i]}`)
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = sectionIds.indexOf(entry.target.id)
            if (idx !== -1) setActiveSection(idx)
          }
        })
      },
      { rootMargin: '-20% 0px -60% 0px' }
    )
    sectionIds.forEach((id: string) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [p.sections])

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      {/* HERO: same structure as the other initiative pages */}
      <section className="ip-hero faq-hero">
        <div className="ip-hero-inner">
          <div className="ip-hero-text">
            <span className="ip-hero-goal-label">{p.programLabel}</span>
            <h1 className="ip-hero-name">{p.heading}</h1>
          </div>
        </div>
      </section>

      {/* "Back to:" + "Frequently Asked Questions" heading */}
      <section className="ip-section ip-section-white faq-top-block" style={{ paddingBottom: 0 }}>
        <div className="ip-content-inner">
          <p className="ip-section-body faq-back">
            <strong style={{ color: NAVY }}>{p.backLabel}</strong>{' '}
            <Link href={backHref} style={{ color: NAVY, textDecoration: 'underline' }}>
              {p.backLink}
            </Link>
          </p>
          <hr className="faq-thin-divider" style={{ border: 'none', borderTop: '1px solid rgba(10,17,40,0.15)' }} />
          <p className="ip-section-body faq-heading" style={{ color: NAVY, fontWeight: 700 }}>
            {p.tocHeading}
          </p>
          <hr style={{ border: 'none', borderTop: '2.5px solid ' + NAVY, margin: 0 }} />
        </div>
      </section>

      {/* Two-column: TOC + accordion content */}
      <section className="ip-section ip-section-white faq-grid-block">
        <div className="ip-content-inner faq-grid" ref={gridRef}>
          {/* Left: sticky TOC with active tracking */}
          <nav className="faq-toc">
            <div className="faq-toc-inner" ref={tocInnerRef}>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {p.sections.map((section: { title: string; items: { q: string; a: string }[] }, i: number) => (
                <li key={i} style={{ marginBottom: '10px' }}>
                  <a
                    href={`#section-${SECTION_LETTERS[i]}`}
                    onClick={() => setActiveSection(i)}
                    className="ip-section-body faq-toc-link"
                    style={{
                      color: NAVY,
                      textDecoration: 'none',
                      fontWeight: activeSection === i ? 700 : 400,
                    }}
                  >
                    [{SECTION_LETTERS[i]}] {section.title}
                  </a>
                </li>
              ))}
            </ul>
            </div>
          </nav>

          {/* Right: FAQ accordion content */}
          <div style={{ minWidth: 0 }}>
            {p.sections.map((section: { title: string; items: { q: string; a: string }[] }, i: number) => (
              <div key={i} id={`section-${SECTION_LETTERS[i]}`} style={{ marginBottom: '56px', scrollMarginTop: '96px' }}>
                <h2 className="faq-section-title" style={{ color: NAVY, fontWeight: 700, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif', margin: '0 0 12px' }}>
                  [{SECTION_LETTERS[i]}] {section.title}
                </h2>
                {section.items.map((item: { q: string; a: string }, j: number) => {
                  const key = `${SECTION_LETTERS[i]}${j + 1}`
                  const isOpen = !!openItems[key]
                  return (
                    <div key={j} id={`faq-${key}`} style={{ borderBottom: '1px solid rgba(10,17,40,0.1)', scrollMarginTop: '96px' }}>
                      <button
                        onClick={() => toggle(key)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '16px',
                          padding: '20px 0',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span className="ip-section-body" style={{ color: NAVY, fontWeight: 600 }}>
                          [{key}] {item.q}
                        </span>
                        <ChevronIcon open={isOpen} />
                      </button>
                      {isOpen && (
                        <div style={{ paddingBottom: '20px' }}>
                          {answerBlocks(item.a).map((block, b) => block.type === 'list' ? (
                            <ul key={b} className="rp-detail-list ip-section-body faq-answer" style={{ margin: b ? '8px 0 0' : 0, color: '#333' }}>
                              {block.lines.map((line, l) => <li key={l}>{rich(line, goTo)}</li>)}
                            </ul>
                          ) : (
                            <p key={b} className="ip-section-body faq-answer" style={{ margin: b ? '8px 0 0' : 0, color: '#333' }}>
                              {rich(block.lines[0], goTo)}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Contact line: outside the grid so it starts at the TOC's left edge */}
        <div className="ip-content-inner">
          <p className="ip-section-body" style={{ margin: '8px 0 0' }}>
            {p.contactText}
            <a href="mailto:programs@gwags.org" className="donate-email-link" style={{ color: NAVY }}>programs@gwags.org</a>.
          </p>
        </div>
      </section>

      <Footer lang={lang} />
    </main>
  )
}
