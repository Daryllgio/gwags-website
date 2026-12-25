'use client'
import { useRef, useState, useEffect, Fragment } from 'react'
import Link from '@/components/LocaleLink'
import Image from 'next/image'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import Lightbox from '@/components/Lightbox'
import { Lang, t } from '@/lib/translations'
import { useArrowPress } from '@/lib/useArrowPress'

interface RichBodyItem {
  label: string
  text: string
  items?: string[]
}

export interface KeyDateItem {
  label: string
  date: string
}

export interface CarouselEvent {
  label: string
  href: string
  items: string[]
  imagePosition?: string
  /** Opt-in style variant for this event's carousel cards, e.g. 'scholars'.
   *  Appends `ip-carousel-card-{variant}` / `ip-carousel-card-img-{variant}`
   *  so per-event sizing never leaks into the shared default classes. */
  cardVariant?: string
}

export interface StatItem {
  value: string
  label: string
}

export interface InitiativePageData {
  hero: {
    name: string
    goal: string
    image?: string
  }
  sections: Array<{
    heading: string
    body?: string
    richBody?: RichBodyItem[]
  }>
  keyDates?: {
    heading: string
    batch: string
    items: KeyDateItem[]
  }
  stats?: {
    heading: string
    subheading: string
    items: StatItem[]
  }
  apply?: string
  applyHref?: string
  /** Renders the apply button as a non-interactive, visibly closed state
   * instead of a link — used while the Scholars application isn't yet open. */
  applyDisabled?: boolean
  /** Navy apply button (same look as the research page button) */
  applyNavy?: boolean
  /** When true, renders the "contact us at programs@gwags.org" line near the
   * application/information area. */
  programContact?: boolean
  carousel: {
    heading: string
    events: CarouselEvent[]
  }
  /** Who the program is named after: shown as the last content section. */
  namesake?: {
    heading: string
    body: string[]
    image: string
    imageAlt: string
    caption: string
  }
}

interface Props {
  lang: Lang
  onToggleLang: () => void
  data: InitiativePageData
}

export default function InitiativePage({ lang, onToggleLang, data }: Props) {
  return (
    <main>
      <Nav lang={lang} onToggleLang={onToggleLang} />
      <HeroSection hero={data.hero} lang={lang} />
      {data.sections.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider />}
          <ContentSection heading={s.heading} body={s.body} richBody={s.richBody} />
        </Fragment>
      ))}
      {data.namesake && (
        <>
          <Divider />
          <NamesakeSection namesake={data.namesake} />
        </>
      )}
      {data.keyDates && (
        <>
          <Divider />
          <KeyDatesSection keyDates={data.keyDates} />
        </>
      )}
      {data.stats && <StatsSection stats={data.stats} />}
      {data.apply && <ApplySection label={data.apply} href={data.applyHref ?? '#'} disabled={data.applyDisabled} navy={data.applyNavy} />}
      {data.programContact && <ProgramContactNote lang={lang} />}
      {!data.stats && <Divider />}
      <CarouselSection carousel={data.carousel} lang={lang} />
      <Footer lang={lang} />
    </main>
  )
}

export function HeroSection({ hero, lang }: { hero: InitiativePageData['hero']; lang: Lang }) {
  return (
    <section className="ip-hero">
      <div className="ip-hero-inner">
        <div className="ip-hero-text">
          <h1 className="ip-hero-name">{hero.name}</h1>
          <span className="ip-hero-goal-label">{t[lang].common.goalLabel}</span>
          <p className="ip-hero-goal">{hero.goal}</p>
        </div>
        <div className="ip-hero-img-wrap">
          {hero.image && (
            <Image src={hero.image} alt={hero.name} fill priority style={{ objectFit: 'cover' }} />
          )}
        </div>
      </div>
    </section>
  )
}

export function Divider() {
  return <div className="ip-divider" />
}

function ContentSection({ heading, body, richBody }: {
  heading: string
  body?: string
  richBody?: RichBodyItem[]
}) {
  return (
    <section className="ip-section ip-section-white">
      <div className="ip-content-inner">
        <div className="ip-grid">
          <h2 className="ip-section-heading">{heading}</h2>
          <div>
            {body && body.split('\n\n').map((para, i) => (
              <p key={i} className="ip-section-body">{para}</p>
            ))}
            {richBody && (
              <dl className="ip-rich-body">
                {richBody.map((item, i) => (
                  <div key={i} className="ip-rich-item">
                    <dt className="ip-rich-label">{item.label}</dt>
                    <dd className="ip-rich-text">{item.text}</dd>
                    {item.items && (
                      <dd>
                        <ul className="ip-rich-list">
                          {item.items.map((li, j) => <li key={j}>{li}</li>)}
                        </ul>
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/* Two columns like the content sections. Row 1: heading (left). Row 2: photo
   and names caption (left), text (right), so the text starts level with the
   top of the photo. On phones it stacks: heading, photo, caption, text. */
function NamesakeSection({ namesake }: { namesake: NonNullable<InitiativePageData['namesake']> }) {
  return (
    <section className="ip-section ip-section-white">
      <div className="ip-content-inner">
        <div className="ip-namesake-grid">
          <h2 className="ip-section-heading ip-namesake-heading">{namesake.heading}</h2>
          <figure className="ip-namesake-figure">
            <div className="ip-namesake-photo">
              <Image src={namesake.image} alt={namesake.imageAlt} fill sizes="(max-width: 767px) 100vw, 440px" style={{ objectFit: 'cover', objectPosition: '50% 40%' }} />
            </div>
            <figcaption className="ip-namesake-caption">{namesake.caption}</figcaption>
          </figure>
          <div className="ip-namesake-text">
            {namesake.body.map((para, i) => (
              <p key={i} className="ip-section-body">{para}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function KeyDatesSection({ keyDates }: { keyDates: NonNullable<InitiativePageData['keyDates']> }) {
  return (
    <section className="ip-section ip-section-white">
      <div className="ip-content-inner">
        <div className="ip-grid">
          <div>
            <h2 className="ip-section-heading">{keyDates.heading}</h2>
            <span className="ip-section-batch">{keyDates.batch}</span>
          </div>
          <ul className="ip-dates-list">
            {keyDates.items.map((item, i) => (
              <li key={i} className="ip-dates-row">
                <span className="ip-dates-label">{item.label}</span>
                <span className="ip-dates-val">{item.date}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function StatsSection({ stats }: { stats: NonNullable<InitiativePageData['stats']> }) {
  return (
    <section className="ip-stats-wrap">
      <div className="ip-stats-box">
        <h2 className="ip-stats-heading">{stats.heading}</h2>
        <p className="ip-stats-subheading">{stats.subheading}</p>
        <div className={`ip-stats-grid ip-stats-grid-${stats.items.length}`}>
          {stats.items.map((item, i) => (
            <div key={i} className="ip-stats-item">
              <span className="ip-stats-value">{item.value}</span>
              <span className="ip-stats-label">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function ProgramContactNote({ lang }: { lang: Lang }) {
  const c = t[lang].common
  // Wrapped in the same section/content-inner container as the content
  // sections so it sits on the exact left edge as the section headings, and
  // reuses `.ip-section-body` for identical body-text size/line-height/color
  // across all breakpoints.
  return (
    <section className="ip-section ip-section-white">
      <div className="ip-content-inner">
        <p className="ip-section-body">
          {c.programContactBefore}
          <a href="mailto:programs@gwags.org" className="ip-program-contact-link">programs@gwags.org</a>
          {c.programContactAfter}
        </p>
      </div>
    </section>
  )
}

function ApplySection({ label, href, disabled, navy }: { label: string; href: string; disabled?: boolean; navy?: boolean }) {
  return (
    <section className="ip-apply-section">
      {disabled ? (
        <span className={`ip-apply-btn ip-apply-btn-disabled${navy ? ' ip-apply-btn-navy' : ''}`} aria-disabled="true">{label}</span>
      ) : (
        <Link href={href} className={`ip-apply-btn${navy ? ' ip-apply-btn-navy' : ''}`}>{label}</Link>
      )}
    </section>
  )
}

export function CarouselSection({ carousel, lang }: { carousel: InitiativePageData['carousel']; lang: Lang }) {
  const [lbEvent, setLbEvent] = useState<number | null>(null)
  const [lbIndex, setLbIndex] = useState<number | null>(null)

  function openLightbox(eventIdx: number, imgIdx: number) {
    setLbEvent(eventIdx)
    setLbIndex(imgIdx)
  }

  function closeLightbox() {
    setLbEvent(null)
    setLbIndex(null)
  }

  const activeEvent = lbEvent !== null ? carousel.events[lbEvent] : null

  return (
    <section className="ip-carousel-section ip-section-white">
      <div className="ip-carousel-inner">
        <h2 className="ip-section-heading ip-carousel-heading">{carousel.heading}</h2>
        {carousel.events.map((event, i) => (
          <div key={i} className={i > 0 ? 'ip-event-track-gap' : undefined}>
            <EventTrack event={event} onImageClick={(idx) => openLightbox(i, idx)} lang={lang} />
          </div>
        ))}
      </div>
      {activeEvent && (
        <Lightbox
          count={activeEvent.items.length}
          images={activeEvent.items}
          openIndex={lbIndex}
          onClose={closeLightbox}
          lang={lang}
        />
      )}
    </section>
  )
}

function EventTrack({ event, onImageClick, lang }: { event: CarouselEvent; onImageClick: (i: number) => void; lang: Lang }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)
  const { pressed, setPressed, leftRef, rightRef } = useArrowPress(atStart, atEnd)

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    function check() {
      if (!el) return
      const maxScroll = el.scrollWidth - el.clientWidth
      setAtStart(el.scrollLeft <= 0)
      setAtEnd(maxScroll <= 1 || el.scrollLeft >= maxScroll - 1)
    }
    check()
    el.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', check)
      ro.disconnect()
    }
  }, [])

  function scrollLeft() {
    trackRef.current?.scrollBy({ left: -260, behavior: 'smooth' })
  }

  function scrollRight() {
    trackRef.current?.scrollBy({ left: 260, behavior: 'smooth' })
  }

  return (
    <>
      <div className="ip-batch-row">
        <Link href={event.href} className="ip-batch-link">
          {event.label}
        </Link>
        <div className="ip-batch-arrows">
          <button
            ref={leftRef}
            className={`ip-chevron-btn${pressed === 'left' ? ' ip-chevron-btn-pressed' : ''}`}
            onClick={atStart ? undefined : () => { scrollLeft(); setPressed('left') }}
            aria-label={t[lang].common.scrollLeft}
            style={{ opacity: atStart ? 0.3 : 1, cursor: atStart ? 'default' : 'pointer' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.5 19 L6.5 12 L12.5 5 M6.5 12 L17.5 12" />
            </svg>
          </button>
          <button
            ref={rightRef}
            className={`ip-chevron-btn${pressed === 'right' ? ' ip-chevron-btn-pressed' : ''}`}
            onClick={atEnd ? undefined : () => { scrollRight(); setPressed('right') }}
            aria-label={t[lang].common.scrollRight}
            style={{ opacity: atEnd ? 0.3 : 1, cursor: atEnd ? 'default' : 'pointer' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11.5 5 L17.5 12 L11.5 19 M17.5 12 L6.5 12" />
            </svg>
          </button>
        </div>
      </div>
      <div className="ip-carousel-track" ref={trackRef}>
        {event.items.map((src, i) => (
          <div
            key={i}
            className={`ip-carousel-card${event.cardVariant ? ` ip-carousel-card-${event.cardVariant}` : ''}`}
            onClick={() => onImageClick(i)}
          >
            <div className={`ip-carousel-card-img${event.cardVariant ? ` ip-carousel-card-img-${event.cardVariant}` : ''}`}>
              {src && <Image src={src} alt={event.label} fill style={{ objectFit: 'cover', objectPosition: event.imagePosition ?? 'center' }} />}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
