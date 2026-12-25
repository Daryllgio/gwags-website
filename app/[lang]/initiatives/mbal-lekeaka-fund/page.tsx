'use client'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'
import InitiativePage from '@/components/InitiativePage'

export default function MbalLekeakaPage() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].mbalLekeakaPage

  return (
    <InitiativePage
      lang={lang}
      onToggleLang={toggleLang}
      data={{
        hero: p.hero,
        sections: p.sections,
        namesake: p.namesake,
        apply: p.apply,
        applyHref: '/apply/mbal-lekeaka-fund',
        applyNavy: true,
        programContact: true,
        carousel: p.carousel,
      }}
    />
  )
}
