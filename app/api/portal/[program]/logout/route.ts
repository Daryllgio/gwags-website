import { isPortalProgram } from '@/lib/portal/programs'
import { json, setSessionCookie } from '@/lib/portal/http'

export const runtime = 'nodejs'

/* Save Draft signs the applicant out; the draft stays stored. */
export async function POST(_req: Request, { params }: { params: { program: string } }) {
  if (!isPortalProgram(params.program)) return json({ error: 'Not found.' }, 404)
  return setSessionCookie(json({ ok: true }), params.program, '')
}
