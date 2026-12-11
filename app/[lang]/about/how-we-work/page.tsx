'use client'
import { useEffect } from 'react'
import { useLang } from '@/lib/useLang'
import Link from '@/components/LocaleLink'
import Image from 'next/image'
import { Lang, t } from '@/lib/translations'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
export default function HowWeWorkPage() {
  const [lang, toggleLang] = useLang()

  // Opening the page with a section in the address (#vision-mission, used by
  // the homepage link and the old /about/our-role address) scrolls to that
  // section once the page has rendered. The section is then removed from the
  // address, so reloading or sharing the page starts at the top as usual.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (!id) return
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }, 50)
    return () => window.clearTimeout(t)
  }, [])

  return (
    <main>
      <Nav lang={lang} onToggleLang={toggleLang} />
      <HeroSection lang={lang} />
      <VisionMissionSection lang={lang} />
      <SplitSection lang={lang} />
      <InitiativeStrip lang={lang} />
      <CoordinationSection lang={lang} />
      <WorkingWithSection lang={lang} />
      <CTASection lang={lang} />
      <Footer lang={lang} />
    </main>
  )
}

/* ── Hero ──
   Same layout and photo as the former Our Role page hero (white background,
   text block, wide photo below), with the How We Work text. */
function HeroSection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.hero
  return (
    <section className="or-hero">
      <div className="or-hero-inner">
        <div style={{ maxWidth: '760px' }}>
          <p className="eyebrow" style={{ color: '#0A1128', letterSpacing: '0.22em', margin: '0 0 24px 0' }}>
            {p.eyebrow}
          </p>
          <h1 className="or-hero-h1" style={{ color: '#0A1128', fontSize: '40px', fontWeight: 400, fontFamily: 'Georgia, serif', lineHeight: 1.18, margin: '0 0 28px 0' }}>
            {p.h1}
          </h1>
          <p className="body-text" style={{ color: '#0A1128', fontSize: '18px', lineHeight: 1.8, maxWidth: '600px', margin: 0 }}>
            {p.body}
          </p>
        </div>

        <img src="/images/about/our-role.jpg" alt={p.h1} className="or-hero-img" style={{ display: 'block', width: '100%', height: '650px', objectFit: 'cover', borderRadius: '4px', margin: '60px auto 0' }} />
      </div>
    </section>
  )
}

/* ── Vision and Mission ──
   Linked directly from the homepage ("Our vision and mission") and from the
   old /about/our-role address, both of which land on #vision-mission. */
function VisionMissionSection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.visionMission
  return (
    <section id="vision-mission" className="or-vm-section">
      <div className="or-vm-grid">
        <div className="or-vm-block">
          <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.2em', margin: '0 0 12px 0' }}>
            {p.vision.label}
          </p>
          <p className="or-vm-main" style={{ fontSize: '19px', color: '#0A1128', fontFamily: 'Georgia, serif', fontWeight: 500, lineHeight: 1.6, margin: '0 0 16px 0' }}>
            {p.vision.main}
          </p>
          <p className="body-text" style={{ fontSize: '18px', color: '#4A4A4A', lineHeight: 1.8, margin: 0 }}>
            {p.vision.expansion}
          </p>
        </div>

        <div className="or-vm-block">
          <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.2em', margin: '0 0 12px 0' }}>
            {p.mission.label}
          </p>
          <p className="or-vm-main" style={{ fontSize: '19px', color: '#0A1128', fontFamily: 'Georgia, serif', fontWeight: 500, lineHeight: 1.6, margin: '0 0 16px 0' }}>
            {p.mission.main}
          </p>
          <p className="body-text" style={{ fontSize: '18px', color: '#4A4A4A', lineHeight: 1.8, margin: 0 }}>
            {p.mission.expansion}
          </p>
        </div>
      </div>
    </section>
  )
}

/* ── Split Screen ── */
function SplitSection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.split
  return (
    <div className="hww-split-outer">
      <div className="hww-split">
      <div className="hww-split-left">
        <div className="hww-split-content">
          <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.2em', margin: '0 0 16px 0' }}>
            {p.left.label}
          </p>
          <h2 style={{ color: '#ffffff', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 20px 0', lineHeight: 1.3 }}>
            {p.left.heading}
          </h2>
          {p.left.body.map((para, i) => (
            <p key={i} className="body-text" style={{ color: 'rgba(255,255,255,0.85)', fontSize: '18px', lineHeight: 1.85, margin: i < p.left.body.length - 1 ? '0 0 20px 0' : '0' }}>
              {para}
            </p>
          ))}
        </div>
      </div>

      <div className="hww-split-right">
        <div className="hww-split-content">
          <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.2em', margin: '0 0 16px 0' }}>
            {p.right.label}
          </p>
          <h2 style={{ color: '#0A1128', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 20px 0', lineHeight: 1.3 }}>
            {p.right.heading}
          </h2>
          {p.right.body.map((para, i) => (
            <p key={i} className="body-text" style={{ color: '#4A4A4A', fontSize: '18px', lineHeight: 1.85, margin: i < p.right.body.length - 1 ? '0 0 20px 0' : '0' }}>
              {para}
            </p>
          ))}
        </div>
      </div>
    </div>
    </div>
  )
}

/* ── Initiative Strip (cards match the homepage Initiatives design) ── */
const initiativeImagePlaceholders = [
  '/images/scholars/scholars-image-ii.png',
  '/images/mbal-lekeaka-fund/mbf.jpg',
  '/images/health-outreach/nguti-health-campaign/2T8A1050.jpg',
  '/images/ajong-foretia/coeur-de-jesus/DSC_1215.JPG',
]

const initiativeImagePositions: (string | undefined)[] = [
  'center 15%',
]

function InitiativeStrip({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.initiatives
  return (
    <section className="hww-init-strip" style={{ background: '#ffffff', padding: '60px 28px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.22em', margin: '0 0 16px 0' }}>
        {p.eyebrow}
      </p>
      <h2 style={{ color: '#0A1128', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 14px 0', lineHeight: 1.25, maxWidth: '500px' }}>
        {p.h2}
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px' }} className="initiatives-grid">
        {p.items.map((item, i) => (
            <div key={i} className="initiative-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <Link href={item.href} style={{ display: 'block', textDecoration: 'none' }}>
                <div className="ini-img-ph" style={{ height: '220px', width: '100%', background: '#E6E3DC', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: '4px', position: 'relative', overflow: 'hidden' }}>
                  {initiativeImagePlaceholders[i].startsWith('/images/') ? (
                    <Image src={initiativeImagePlaceholders[i]} alt={item.title} fill style={{ objectFit: 'cover', objectPosition: initiativeImagePositions[i] || 'center' }} />
                  ) : (
                    <span style={{ color: 'rgba(10,17,40,0.35)', fontSize: '12px', letterSpacing: '0.1em' }}>
                      {initiativeImagePlaceholders[i]}
                    </span>
                  )}
                </div>
              </Link>
              <div className="ini-card-body" style={{ padding: '14px 0 20px 0', display: 'flex', flexDirection: 'column', flex: 1 }}>
                <Link href={item.href} className="ini-card-title ini-card-title-link" style={{ color: '#0A1128', fontSize: '18px', fontWeight: 500, marginBottom: '12px', lineHeight: 1.35, display: 'block', textDecoration: 'none' }}>
                  <span className="ini-title-underline">{item.title}</span>
                </Link>
                <p className="body-text ini-card-desc" style={{ color: '#4A4A4A', fontSize: '17px', lineHeight: 1.68, flex: 1, margin: 0 }}>
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
      </div>
      </div>
    </section>
  )
}

/* ── Coordination Model ── */
function CoordinationSection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.coordination
  return (
    <section className="hww-coordination-section" style={{ background: '#F7F6F3', padding: '80px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.22em', margin: '0 0 16px 0' }}>
          {p.eyebrow}
        </p>
        <h2 style={{ color: '#0A1128', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 16px 0', lineHeight: 1.25 }}>
          {p.h2}
        </h2>
        <p className="body-text" style={{ color: '#4A4A4A', fontSize: '18px', lineHeight: 1.75, maxWidth: '650px', margin: '0 0 60px 0' }}>
          {p.intro}
        </p>

        <div className="hww-steps">
          {p.steps.map((step, i) => (
            <div key={i} className="hww-step">
              <div className="hww-step-num">{i + 1}</div>
              <div className="hww-step-line" />
              <div className="hww-step-content">
                <h3 className="hww-step-title" style={{ color: '#0A1128', fontSize: '18px', fontWeight: 600, margin: '0 0 12px 0', fontFamily: 'Georgia, serif' }}>
                  {step.title}
                </h3>
                <p className="body-text hww-step-body" style={{ color: '#4A4A4A', fontSize: '18px', lineHeight: 1.8, margin: 0 }}>
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Working With Gwags ── */
function WorkingWithSection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.workingWith
  return (
    <section className="hww-working-with-section" style={{ background: '#0A1128', padding: '80px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.22em', margin: '0 0 16px 0' }}>
          {p.eyebrow}
        </p>
        <h2 style={{ color: '#ffffff', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 20px 0', lineHeight: 1.25 }}>
          {p.h2}
        </h2>
        <p className="body-text" style={{ color: 'rgba(255,255,255,0.85)', fontSize: '18px', lineHeight: 1.75, maxWidth: '720px', margin: '0 0 48px 0' }}>
          {p.intro}
        </p>
        <div className="hww-cards-grid">
          {p.cards.map((card, i) => (
            <div key={i} className="hww-card">
              <h3 className="hww-card-title" style={{ color: '#ffffff', fontSize: '18px', fontWeight: 600, margin: '0 0 12px 0' }}>
                {card.title}
              </h3>
              <p className="body-text hww-card-desc" style={{ color: 'rgba(255,255,255,0.85)', fontSize: '17px', lineHeight: 1.75, margin: 0 }}>
                {card.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── CTA ── */
function CTASection({ lang }: { lang: Lang }) {
  const p = t[lang].howWeWork.cta
  return (
    <section className="hww-cta">
      <h2 style={{ color: '#0A1128', fontFamily: 'Georgia, serif', fontSize: '30px', fontWeight: 400, margin: '0 0 16px 0', lineHeight: 1.3 }}>
        {p.h2}
      </h2>
      <p className="body-text" style={{ color: 'rgba(10,17,40,0.65)', fontSize: '18px', maxWidth: '480px', margin: '0 auto 36px', lineHeight: 1.75 }}>
        {p.body}
      </p>
      <div className="hww-cta-buttons" style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link href="/partner" className="hww-cta-btn-dark">{p.btn1}</Link>
        <Link href="/network/join" className="hww-cta-btn-outline">{p.btn2}</Link>
      </div>
    </section>
  )
}
