import { NextRequest, NextResponse } from 'next/server'
import { isScholarsApplicationOpen, isResearchApplicationOpen } from '@/lib/featureFlags'

/* Route-level enforcement of each application's open/closed state. This is what
   actually stops a visitor who manually types /apply/... in Production; the
   disabled "Apply now" button is not a security boundary. Every API route also
   re-checks its own flag (defense in depth), so a direct API call is never
   protected by middleware alone. */
export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname
  const isApi = path.startsWith('/api/')

  let open = true
  let redirectTo = '/'
  if (path.startsWith('/apply/scholars') || path.startsWith('/api/apply/scholars') || path.startsWith('/api/portal/scholars')) {
    open = isScholarsApplicationOpen()
    redirectTo = '/initiatives/scholars'
  } else if (path.startsWith('/apply/research') || path.startsWith('/api/apply/research')) {
    open = isResearchApplicationOpen()
    redirectTo = '/initiatives/research'
  }

  if (open) return NextResponse.next()
  if (isApi) return NextResponse.json({ error: 'Applications are not currently open.' }, { status: 403 })
  return NextResponse.redirect(new URL(redirectTo, req.url))
}

export const config = {
  matcher: [
    '/apply/scholars',
    '/api/apply/scholars',
    '/api/portal/scholars/:path*',
    '/apply/research',
    '/apply/research/:path*',
    '/api/apply/research/:path*',
  ],
}
