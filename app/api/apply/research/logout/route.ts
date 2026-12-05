import { NextResponse } from 'next/server'
import { RESEARCH_SESSION_COOKIE } from '@/lib/researchSession'

export const runtime = 'nodejs'

/* Signs the applicant out (used by Save Draft). The draft itself stays in
   the database; they get back in with a new emailed code. */
export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(RESEARCH_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return res
}
