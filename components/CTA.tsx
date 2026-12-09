import Link from '@/components/LocaleLink'
import { Lang, t } from '@/lib/translations'

interface CTAProps {
  lang: Lang
}

export default function CTA({ lang }: CTAProps) {
  const c = t[lang].cta

  return (
    <section className="cta-section" style={{ background: '#0F1E3D', padding: '70px 28px', textAlign: 'center' }}>
      <div style={{ maxWidth: '650px', margin: '0 auto' }}>
        <h2 className="cta-h2" style={{ color: '#fff', fontSize: '30px', fontWeight: 400, fontFamily: 'Georgia, serif', lineHeight: 1.25, marginBottom: '20px' }}>
          {c.h2}
        </h2>
        <p className="body-text" style={{ color: 'rgba(255,255,255,0.92)', fontSize: '18px', lineHeight: 1.78, marginBottom: '40px' }}>
          {c.body}
        </p>
        <div className="cta-buttons" style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            href="/partner"
            className="site-btn-text"
            style={{ background: '#D4AF37', color: '#0A1128', fontSize: '16px', fontWeight: 500, padding: '13px 24px', borderRadius: '3px', cursor: 'pointer', letterSpacing: '0.06em', textDecoration: 'none', display: 'inline-block' }}
          >
            {c.btn1}
          </Link>
          <Link
            href="/network/join"
            className="site-btn-text"
            style={{ background: 'none', color: 'rgba(255,255,255,0.92)', fontSize: '16px', padding: '13px 24px', border: '1px solid rgba(255,255,255,0.85)', borderRadius: '3px', cursor: 'pointer', textDecoration: 'none', display: 'inline-block' }}
          >
            {c.btn2}
          </Link>
        </div>
      </div>
    </section>
  )
}
