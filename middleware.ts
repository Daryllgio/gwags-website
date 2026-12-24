import { NextRequest, NextResponse } from 'next/server'
import { isScholarsApplicationOpen, isResearchApplicationOpen } from '@/lib/featureFlags'
import { LANG_COOKIE, localeOfPath, localizePath, stripLocale } from '@/lib/i18n'

/* Two jobs:

   1. Language routing. English pages live at unprefixed URLs (/volunteer),
      French ones under /fr (/fr/volunteer). Internally all pages sit under
      app/[lang]/, so unprefixed requests are rewritten to /en/... (the URL
      the visitor sees doesn't change), /en/... URLs are redirected to their
      unprefixed form, and a visitor who chose French (gwags-lang cookie) and
      opens an unprefixed link is sent to the French page.

   2. Route-level enforcement of each application's open/closed state. This is
      what actually stops a visitor who manually types /apply/... in
      Production; the disabled "Apply now" button is not a security boundary.
      Every API route also re-checks its own flag (defense in depth), so a
      direct API call is never protected by middleware alone. */

/** Where to send visitors of a closed application, or null if the path is open. */
function closedRedirect(path: string): string | null {
  if (path.startsWith('/apply/scholars') || path.startsWith('/api/apply/scholars') || path.startsWith('/api/portal/scholars')) {
    return isScholarsApplicationOpen() ? null : '/initiatives/scholars'
  }
  if (path.startsWith('/apply/foretia-fellows') || path.startsWith('/api/apply/research')) {
    return isResearchApplicationOpen() ? null : '/initiatives/foretia-fellows'
  }
  return null
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl

  if (pathname.startsWith('/api/')) {
    if (closedRedirect(pathname)) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
    return NextResponse.next()
  }

  // /en/... is never a visible URL: English lives at the unprefixed path.
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    return NextResponse.redirect(new URL(stripLocale(pathname) + search, req.url), 308)
  }

  const lang = localeOfPath(pathname)
  const bare = lang === 'fr' ? stripLocale(pathname) : pathname

  const closedTo = closedRedirect(bare)
  if (closedTo) return NextResponse.redirect(new URL(localizePath(closedTo, lang), req.url))

  // A visitor who switched to French keeps getting French pages, even from
  // an unprefixed link. Switching back to English resets the cookie.
  if (lang === 'en' && req.cookies.get(LANG_COOKIE)?.value === 'fr') {
    return NextResponse.redirect(new URL(localizePath(pathname + search, 'fr'), req.url))
  }

  if (lang === 'fr') return NextResponse.next()
  return NextResponse.rewrite(new URL(`/en${pathname === '/' ? '' : pathname}${search}`, req.url))
}

export const config = {
  // Every path except Next.js internals and files with an extension
  // (images, favicon, robots.txt, sitemap.xml…).
  matcher: ['/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)'],
}
