import 'server-only'
import { get } from '@vercel/blob'

/* Turns a submission's stored files (private Vercel Blob) into email
   attachments, so the team can open CVs, transcripts, letters and legal
   documents straight from the notification email without logging into Vercel.

   Never throws: a file that can't be read, or that would push the email over
   the size budget, is skipped and logged. The notification email still lists
   every file's name and storage path, so nothing is lost. */

// Attachments grow by about a third when encoded for email, and some inbox
// providers reject incoming messages over ~20 MB, so raw attachments are kept
// under 15 MB in total. Typical submissions (a CV, a transcript and a letter,
// or a legal document and a budget) fit comfortably.
const MAX_TOTAL_BYTES = 15 * 1024 * 1024

export interface StoredFile {
  originalFilename: string
  blobPathname: string
}

export interface MailAttachment {
  filename: string
  content: Buffer
}

export async function attachmentsFor(files: StoredFile[]): Promise<MailAttachment[]> {
  const out: MailAttachment[] = []
  let total = 0
  for (const f of files) {
    try {
      const res = await get(f.blobPathname, { access: 'private', useCache: false })
      if (!res || res.statusCode !== 200) {
        console.error('attachmentsFor: file not found in storage')
        continue
      }
      const content = Buffer.from(await new Response(res.stream).arrayBuffer())
      if (total + content.length > MAX_TOTAL_BYTES) {
        console.warn('attachmentsFor: skipped a file to stay under the email size limit')
        continue
      }
      total += content.length
      out.push({ filename: f.originalFilename, content })
    } catch (err) {
      console.error('attachmentsFor: could not read a stored file:', err instanceof Error ? err.message : 'unknown')
    }
  }
  return out
}
