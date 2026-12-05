import 'server-only'
import { NextRequest, NextResponse } from 'next/server'
import { isPortalProgram, type PortalProgram } from './programs'
import { PROGRAM_CONFIG } from './registry'
import { portalCookieName, verifyPortalSession, PORTAL_SESSION_MAX_AGE } from './session'

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status })

/** Validates the [program] segment and that the program is open. Every portal
 * route calls this itself; middleware is not the only gate. */
export function openProgram(raw: string): PortalProgram | NextResponse {
  if (!isPortalProgram(raw)) return json({ error: 'Not found.' }, 404)
  if (!PROGRAM_CONFIG[raw].isOpen()) return json({ error: 'Applications are not currently open.' }, 403)
  return raw
}

export function sessionOf(req: NextRequest, program: PortalProgram) {
  return verifyPortalSession(program, req.cookies.get(portalCookieName(program))?.value)
}

export function setSessionCookie(res: NextResponse, program: PortalProgram, token: string) {
  res.cookies.set(portalCookieName(program), token, { httpOnly: true, secure: process.env.NODE_ENV !== 'development', sameSite: 'lax', path: '/', maxAge: token ? PORTAL_SESSION_MAX_AGE : 0 })
  return res
}
