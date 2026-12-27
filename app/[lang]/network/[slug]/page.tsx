'use client'
import { useLang } from '@/lib/useLang'
import Link from '@/components/LocaleLink'
import Image from 'next/image'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { t } from '@/lib/translations'
import { getOrg, localized } from '@/lib/network'

const NAVY = '#0A1128'
const GOLD = '#D4AF37'

function OrgIcon() {
  return (
    <svg width="72" height="72" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="14" y="24" width="36" height="30" rx="2" stroke="#b8b6b0" strokeWidth="3" />
      <path d="M10 24 L32 10 L54 24" stroke="#b8b6b0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="26" y="38" width="12" height="16" stroke="#b8b6b0" strokeWidth="3" />
    </svg>
  )
}

export default function OrgDetailPage({ params }: { params: { slug: string } }) {
  const [lang, toggleLang] = useLang()
  const n = t[lang].network
  const dt = n.detail
  const org = getOrg(params.slug)

  if (!org) {
    return (
      <main style={{ background: '#ffffff' }}>
        <Nav lang={lang} onToggleLang={toggleLang} />
        <div style={{ padding: '80px 40px', textAlign: 'center' }}>
          <p style={{ color: NAVY, fontSize: '20px' }}>{dt.notFound}</p>
          <Link href="/network" style={{ color: GOLD, fontSize: '16px', textDecoration: 'none', marginTop: '16px', display: 'inline-block' }}>
            ← {dt.back}
          </Link>
        </div>
        <Footer lang={lang} />
      </main>
    )
  }

  const details = [
    { label: dt.sectorLabel, value: localized(org.sector, lang) },
    { label: dt.countryLabel, value: localized(org.country, lang) },
    { label: dt.yearLabel, value: org.year },
  ]

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      {/* Hero — matches initiative page hero: name on top, full-width image below */}
      <section className="ip-hero">
        <div className="ip-hero-inner">
          <div className="ip-hero-text">
            <h1 className="ip-hero-name">{localized(org.name, lang)}</h1>
          </div>
          <div className="ip-hero-img-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {org.logo ? (
              <Image src={org.logoHero || org.logo} alt={localized(org.name, lang)} fill style={{ objectFit: 'cover' }} />
            ) : (
              <OrgIcon />
            )}
          </div>
        </div>
      </section>

      {/* About */}
      <section className="ip-section ip-section-white">
        <div className="ip-content-inner">
          <div className="ip-grid">
            <h2 className="ip-section-heading">{dt.aboutHeading}</h2>
            <div>
              {org.bio[lang].map((para, i) => (
                <p key={i} className="ip-section-body" style={i < org.bio[lang].length - 1 ? { marginBottom: '20px' } : undefined}>{para}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="ip-divider" />

      {/* Details */}
      <section className="ip-section ip-section-white">
        <div className="ip-content-inner">
          <div className="ip-grid">
            <h2 className="ip-section-heading">{dt.detailsHeading}</h2>
            <div className="nw-details-grid">
              {details.map((d, i) => (
                <div key={i} className="nw-detail-item">
                  <span className="nw-detail-label">{d.label}:</span>{' '}
                  <span className="nw-detail-value">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {(org.website || org.instagram || org.linkedin || org.facebook) && (
        <>
          <div className="ip-divider" />

          {/* Connect */}
          <section className="ip-section ip-section-white">
            <div className="ip-content-inner">
              <div className="ip-grid">
                <h2 className="ip-section-heading">{dt.connectHeading}</h2>
                <div className="nw-connect-col">
                  {org.website && (
                    <a href={org.website} target="_blank" rel="noopener noreferrer" className="card-learn-more" style={{ color: NAVY }}>
                      {dt.websiteLabel}
                    </a>
                  )}
                  <div className="nw-connect-row">
                    {org.instagram && (
                      <a href={org.instagram} target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="Instagram">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
                        </svg>
                      </a>
                    )}
                    {org.facebook && (
                      <a href={org.facebook} target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="Facebook">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                        </svg>
                      </a>
                    )}
                    {org.linkedin && (
                      <a href={org.linkedin} target="_blank" rel="noopener noreferrer" className="gi-social-link" aria-label="LinkedIn">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" /><rect x="2" y="9" width="4" height="12" /><circle cx="4" cy="4" r="2" />
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <Footer lang={lang} />
    </main>
  )
}
