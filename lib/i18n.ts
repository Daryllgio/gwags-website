/* URL-based language routing.

   English is served at the unprefixed paths (/volunteer), French under /fr
   (/fr/volunteer). Internally every page lives under app/[lang]/: middleware
   rewrites unprefixed requests to /en/... so the URL stays clean, and
   redirects any visible /en/... URL back to its unprefixed form so each page
   has exactly one English address. */

export const LOCALES = ['en', 'fr'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

/** Cookie that remembers the visitor's last chosen language, so a French
   reader who later opens an unprefixed link lands on the French page. */
export const LANG_COOKIE = 'gwags-lang'

export const isLocale = (x: unknown): x is Locale =>
  typeof x === 'string' && (LOCALES as readonly string[]).includes(x)

/** Language of a visible URL path. */
export function localeOfPath(path: string): Locale {
  return path === '/fr' || path.startsWith('/fr/') || path.startsWith('/fr?') || path.startsWith('/fr#') ? 'fr' : 'en'
}

/** Removes a leading /fr or /en, keeping query and hash: "/fr/a?b#c" → "/a?b#c". */
export function stripLocale(path: string): string {
  const m = path.match(/^\/(fr|en)(?=\/|\?|#|$)/)
  if (!m) return path
  const rest = path.slice(m[0].length)
  return rest === '' || rest.startsWith('?') || rest.startsWith('#') ? '/' + rest : rest
}

/** True for paths that are site pages (not API routes or static files). */
export function isPagePath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false
  if (path.startsWith('/api/') || path === '/api') return false
  if (path.startsWith('/_next')) return false
  const pathname = path.split(/[?#]/)[0]
  // Static files (images, favicons, PDFs…) have an extension in their last segment.
  return !/\.[a-z0-9]{2,5}$/i.test(pathname)
}

/** Visible URL for a site path in a language: "/volunteer" → "/fr/volunteer"
   in French, unchanged in English. Non-page paths are returned as is. */
export function localizePath(path: string, lang: Locale): string {
  if (!isPagePath(path)) return path
  const bare = stripLocale(path)
  if (lang === 'en') return bare
  if (bare === '/') return '/fr'
  if (bare.startsWith('/?') || bare.startsWith('/#')) return '/fr' + bare.slice(1)
  return '/fr' + bare
}
