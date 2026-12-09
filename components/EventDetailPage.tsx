'use client'
import { useState, useEffect, Fragment } from 'react'
import Image from 'next/image'
import Link from '@/components/LocaleLink'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import Lightbox from '@/components/Lightbox'
import { Lang } from '@/lib/translations'

interface RichBodyItem {
  label: string
  text: string
  fullWidth?: boolean
}

export interface EventSection {
  heading: string
  body?: string
  richBody?: RichBodyItem[]
  detailGrid?: RichBodyItem[]
  detailGridCompact?: boolean
}

interface StatsData {
  heading: string
  subheading: string
  items: Array<{ value: string; label: string }>
}

export interface EventDetailData {
  heroTitle?: string
  heroImage?: string
  heroImagePosition?: string
  sections: EventSection[]
  stats?: StatsData
  gallery?: {
    heading: string
    count: number
    images?: string[]
  }
  galleryLink?: {
    text: string
    href: string
  }
}

interface Props {
  lang: Lang
  onToggleLang: () => void
  data: EventDetailData
}

function Divider() {
  return <div className="ip-divider" />
}

function ContentSection({ heading, body, richBody, detailGrid, detailGridCompact }: EventSection) {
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
                  </div>
                ))}
              </dl>
            )}
            {detailGrid && (
              <div className={`ed-detail-grid${detailGridCompact ? ' ed-detail-grid-compact' : ''}`}>
                {detailGrid.map((item, i) => (
                  <div key={i} className={`ed-detail-item${item.fullWidth ? ' ed-detail-item-full' : ''}`}>
                    <span className="ed-detail-label">{item.label}</span>
                    <span className="ed-detail-value">{item.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function StatsSection({ stats }: { stats: StatsData }) {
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

function GallerySection({ gallery, lang }: { gallery: NonNullable<EventDetailData['gallery']>; lang: Lang }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const count = gallery.images?.length ?? gallery.count

  return (
    <section id="gallery" className="ed-gallery-section">
      <div className="ip-content-inner">
        <h2 className="ip-section-heading ed-gallery-heading">{gallery.heading}</h2>
      </div>
      <div className="ed-gallery-inner">
        <div className="ed-gallery-grid">
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="ed-gallery-img" onClick={() => setOpenIndex(i)}>
              {gallery.images?.[i] && (
                <Image src={gallery.images[i]} alt={`${gallery.heading} ${i + 1}`} fill style={{ objectFit: 'cover' }} />
              )}
            </div>
          ))}
        </div>
      </div>
      <Lightbox count={count} images={gallery.images} openIndex={openIndex} onClose={() => setOpenIndex(null)} lang={lang} />
    </section>
  )
}

export default function EventDetailPage({ lang, onToggleLang, data }: Props) {
  // Reading location.hash synchronously on mount is one tick too early during
  // a client-side route change — the hash and this page's final layout can
  // both still be settling, so the check below would silently see an empty
  // hash and land at the top of the page instead of the gallery. Deferring
  // two animation frames waits that out; the scroll-margin-top on
  // .ed-gallery-section keeps the sticky nav clear once we do scroll.
  useEffect(() => {
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (window.location.hash !== '#gallery') return
        document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [])

  return (
    <main>
      <Nav lang={lang} onToggleLang={onToggleLang} />
      <section className="ed-hero">
        <div className="ed-hero-inner">
          {data.heroTitle && <h1 className="ed-hero-title">{data.heroTitle}</h1>}
          <div className="ed-hero-img-wrap">
            {data.heroImage && (
              <Image src={data.heroImage} alt={data.heroTitle || ''} fill priority style={{ objectFit: 'cover', objectPosition: data.heroImagePosition || '50% 50%' }} />
            )}
          </div>
        </div>
      </section>
      {data.sections.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider />}
          <ContentSection heading={s.heading} body={s.body} richBody={s.richBody} detailGrid={s.detailGrid} detailGridCompact={s.detailGridCompact} />
          {i === 0 && data.stats && <StatsSection stats={data.stats} />}
        </Fragment>
      ))}
      {data.gallery && (
        <>
          <Divider />
          <GallerySection gallery={data.gallery} lang={lang} />
        </>
      )}
      {data.galleryLink && (
        <>
          <Divider />
          <section className="ip-section ip-section-white">
            <div className="ip-content-inner">
              <Link href={data.galleryLink.href} className="card-learn-more ed-gallery-link">{data.galleryLink.text}</Link>
            </div>
          </section>
        </>
      )}
      <Footer lang={lang} />
    </main>
  )
}
