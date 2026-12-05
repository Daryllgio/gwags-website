import { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { uploadFormFile, deleteFormFile } from '@/lib/formUploads'
import { db } from '@/lib/db/client'
import { portalDrafts } from '@/lib/db/schema'
import { getPortalDraft } from '@/lib/portal/drafts'
import { UPLOAD_FIELDS, type PortalAnswers } from '@/lib/portal/programs'
import { PROGRAM_CONFIG } from '@/lib/portal/registry'
import { json, openProgram, sessionOf } from '@/lib/portal/http'

export const runtime = 'nodejs'

/* Uploads a document mid-draft so it survives signing out. Replacing a file
   deletes the old one; the permanent document row is written at submit. */
export async function POST(req: NextRequest, { params }: { params: { program: string } }) {
  const program = openProgram(params.program)
  if (typeof program !== 'string') return program
  if (isRateLimited(getClientIp(req), 'portal-upload', 20)) return json({ error: 'Too many requests. Please try again later.' }, 429)
  const s = sessionOf(req, program)
  if (!s) return json({ error: 'Not authenticated.' }, 401)

  const form = await req.formData()
  const field = typeof form.get('field') === 'string' ? (form.get('field') as string) : ''
  if (!UPLOAD_FIELDS[program].includes(field)) return json({ error: 'Unknown upload field.' }, 400)
  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return json({ error: 'Please choose a file.' }, 400)

  const draft = await getPortalDraft(program, s.email)
  if (!draft) return json({ error: 'No application found.' }, 404)
  if (draft.status === 'submitted') return json({ error: 'This application has already been submitted.' }, 409)

  const upload = await uploadFormFile(PROGRAM_CONFIG[program].uploadFormType, file)
  if (!upload.ok) return json({ error: upload.message, code: upload.code }, upload.code === 'storage_failure' ? 500 : 400)

  const answers = (draft.answers ?? {}) as PortalAnswers
  const previous = (answers.files as Record<string, { blobPathname?: string } | undefined> | undefined)?.[field]
  if (previous?.blobPathname) await deleteFormFile(previous.blobPathname).catch(() => {})
  const files = { ...(answers.files ?? {}), [field]: { blobPathname: upload.pathname, originalFilename: file.name, mimeType: file.type, fileSize: file.size } }
  await db.update(portalDrafts).set({ answers: { ...answers, files }, updatedAt: new Date() }).where(eq(portalDrafts.id, draft.id))
  return json({ ok: true, originalFilename: file.name })
}
