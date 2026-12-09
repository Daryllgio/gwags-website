import Link from '@/components/LocaleLink'
import Image from 'next/image'
import { Lang, t } from '@/lib/translations'

interface MoreAboutProps {
  lang: Lang
}

const imagePlaceholders = [
  'Photo: Our Story',
  'Photo: How We Work',
  'Photo: Our Network',
]

const cardImages: (string | undefined)[] = [
  '/images/about/our-story.jpg',
  '/images/about/how-we-work.jpg',
  '/images/health-outreach/nguti-health-campaign/2T8A0977.jpg',
]

export default function MoreAbout({ lang }: MoreAboutProps) {
  const m = t[lang].moreAbout

  return (
    <section className="more-about-section" style={{ background: '#ffffff', padding: '70px 28px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>

        <p className="eyebrow" style={{ color: '#D4AF37', letterSpacing: '0.15em', marginBottom: '16px', fontFamily: 'inherit' }}>
          {m.heading}
        </p>
        <h2 className="ma-heading" style={{ color: '#0A1128', fontSize: '30px', fontWeight: 400, fontFamily: 'Georgia, "Times New Roman", serif', lineHeight: 1.25, marginBottom: '48px' }}>
          {m.h2}
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px' }} className="more-about-grid">
          {m.cards.map((card, i) => (
            <div key={i} className="more-about-card">
              <div className="ma-img-ph" style={{ height: '220px', width: '100%', background: '#F7F6F3', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', position: 'relative', overflow: 'hidden' }}>
                {cardImages[i] ? (
                  <Image src={cardImages[i] as string} alt={card.title} fill style={{ objectFit: 'cover' }} />
                ) : (
                  <span style={{ color: 'rgba(10,17,40,0.3)', fontSize: '13px', letterSpacing: '0.1em' }}>
                    {imagePlaceholders[i]}
                  </span>
                )}
              </div>

              <div className="ma-card-body" style={{ padding: '16px 0 24px 0' }}>
                <div className="ma-card-title" style={{ fontFamily: 'Georgia, serif', fontSize: '18px', fontWeight: 600, color: '#0A1128', marginBottom: '10px', lineHeight: 1.3 }}>
                  {card.title}
                </div>
                <p className="body-text ma-card-desc" style={{ fontSize: '17px', color: '#4A4A4A', lineHeight: 1.7 }}>
                  {card.desc}
                </p>
                <Link href={card.href} className="card-learn-more" style={{ color: '#0A1128', marginTop: '12px' }}>
                  {card.link}
                </Link>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  )
}
