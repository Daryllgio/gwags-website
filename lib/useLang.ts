'use client'
import { createContext, createElement, useCallback, useContext, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { Lang } from '@/lib/translations'
import { LANG_COOKIE, localizePath } from '@/lib/i18n'

/* The page language comes from the URL (/fr/... is French), set once per
   request by app/[lang]/layout.tsx through this context, so the server
   renders the right language with no flash of English. */
const LangContext = createContext<Lang>('en')

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const router = useRouter()

  // One-time carry-over from the old language switch, which kept the choice
  // in localStorage: move it to the cookie and open the French page.
  useEffect(() => {
    try {
      if (localStorage.getItem('gwags-lang') !== 'fr') return
      localStorage.removeItem('gwags-lang')
      if (document.cookie.split('; ').some(c => c.startsWith(`${LANG_COOKIE}=`))) return
      document.cookie = `${LANG_COOKIE}=fr; path=/; max-age=31536000; samesite=lax`
      if (lang === 'en') {
        const { pathname, search, hash } = window.location
        router.replace(localizePath(pathname + search + hash, 'fr'), { scroll: false })
      }
    } catch { /* storage unavailable: nothing to carry over */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createElement(LangContext.Provider, { value: lang }, children)
}

/** When the language was last switched, so a page remounted by the switch
   can tell it apart from a fresh visit (the portal reuses its state). */
export const langSwitch = { at: 0 }

/** Current language, plus a function that switches to the other one by
   navigating to the same page under the other language's URL. */
export function useLang(): [Lang, () => void] {
  const lang = useContext(LangContext)
  const router = useRouter()

  const toggleLang = useCallback(() => {
    const next: Lang = lang === 'en' ? 'fr' : 'en'
    // Remembered for a year so unprefixed links open in the chosen language.
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    const { pathname, search, hash } = window.location
    langSwitch.at = Date.now()
    router.push(localizePath(pathname + search + hash, next), { scroll: false })
  }, [lang, router])

  return [lang, toggleLang]
}

/** Converts a site path to the current language's URL ("/volunteer" →
   "/fr/volunteer" on the French site). */
export function useLocalizePath(): (path: string) => string {
  const lang = useContext(LangContext)
  return useCallback((path: string) => localizePath(path, lang), [lang])
}
