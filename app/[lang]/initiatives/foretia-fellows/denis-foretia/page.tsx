'use client'
import Image from 'next/image'
import Link from '@/components/LocaleLink'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'

const NAVY = '#0A1128'

/* Biography of the person the Foretia Fellows Program is named after.
   Same frame as the program's FAQ page: hero, "Back to:" line, then the
   program page's two-column layout (biography left, grey cards right). */
export default function ForetiaBioPage() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].foretiaBioPage

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      <section className="ip-hero faq-hero">
        <div className="ip-hero-inner">
          <div className="ip-hero-text">
            <span className="ip-hero-goal-label">{p.programLabel}</span>
            <h1 className="ip-hero-name">{p.name}</h1>
          </div>
        </div>
      </section>

      <section className="ip-section ip-section-white faq-top-block" style={{ paddingBottom: 0 }}>
        <div className="ip-content-inner">
          <p className="ip-section-body faq-back">
            <strong style={{ color: NAVY }}>{p.backLabel}</strong>{' '}
            <Link href="/initiatives/foretia-fellows" style={{ color: NAVY, textDecoration: 'underline' }}>{p.backLink}</Link>
          </p>
          <hr className="faq-thin-divider" style={{ border: 'none', borderTop: '1px solid rgba(10,17,40,0.15)', marginBottom: 0 }} />
        </div>
      </section>

      <div className="rp-layout bio-layout">
        <div className="rp-main">
          <div className="bio-head">
            <div className="bio-photo">
              <Image src="/images/foretia-fellows/denis-foretia.jpg" alt={p.photoAlt} fill priority sizes="240px" style={{ objectFit: 'cover', objectPosition: '50% 30%' }} />
            </div>
            <div className="bio-id">
              <p className="bio-name">{p.name}</p>
              <p className="bio-credentials">{p.credentials}</p>
              <p className="bio-title">{p.title}</p>
              <div className="pp-connect bio-connect">
                <span className="pp-connect-label">{p.linkedinLabel}</span>
                <a href={p.linkedinHref} target="_blank" rel="noopener noreferrer" className="pp-connect-circle" aria-label="LinkedIn">
                  <span className="pp-connect-in">in</span>
                </a>
              </div>
            </div>
          </div>

          <h2 className="bio-heading">{p.bioHeading}</h2>
          <div className="bio-text">
            {p.bio.map((para: string, i: number) => (
              <p key={i} className="ip-section-body">{para}</p>
            ))}
          </div>
        </div>

        <aside className="rp-sidebar">
          <div className="rp-sidebar-inner">
            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.positionsHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body" style={{ margin: 0 }}>
                {p.positions.map((item: string, i: number) => <li key={i}>{item}</li>)}
              </ul>
            </div>
            <div className="rp-sidebar-block">
              <h4 className="rp-sidebar-heading ip-section-body">{p.educationHeading}</h4>
              <ul className="rp-sidebar-list ip-section-body" style={{ margin: 0 }}>
                {p.education.map((item: string, i: number) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          </div>
        </aside>
      </div>

      <Footer lang={lang} />
    </main>
  )
}
