/* Wipes one applicant's test data so a flow can be run again from scratch.

   Usage:
     npm run reset:applicant -- someone@example.com            # every program
     npm run reset:applicant -- someone@example.com research   # research only
     npm run reset:applicant -- someone@example.com scholars   # scholars only

   For that email it deletes the draft, its access codes, its recommender, the
   submission (documents and typed rows cascade off it) and the uploaded files
   in Vercel Blob. Blobs go first, so no file is orphaned if a later step fails.

   Development only: it runs against DATABASE_URL in .env.local, which is the
   dev Neon branch. It never touches production. */
import { config } from 'dotenv'
import { neon } from '@neondatabase/serverless'
import { del } from '@vercel/blob'

config({ path: '.env.local' })

const email = (process.argv[2] ?? '').trim().toLowerCase()
const only = (process.argv[3] ?? '').trim().toLowerCase()
if (!email.includes('@')) {
  console.error('Usage: npm run reset:applicant -- <email> [research|scholars|network]')
  process.exit(1)
}
if (only && !['research', 'scholars', 'network'].includes(only)) {
  console.error(`Unknown program "${only}". Use research, scholars or network.`)
  process.exit(1)
}
if (!process.env.DATABASE_URL) { console.error('No DATABASE_URL in .env.local.'); process.exit(1) }
if (!process.env.BLOB_READ_WRITE_TOKEN) console.warn('No BLOB_READ_WRITE_TOKEN: uploaded files will be left in storage.')

const sql = neon(process.env.DATABASE_URL)
const doResearch = !only || only === 'research'
const doPortal = !only || only === 'scholars' || only === 'network'
const FORM_TYPE: Record<string, string> = { research: 'research_application', scholars: 'scholars_application', network: 'network_affiliation' }

type Row = Record<string, unknown>
const blobs = new Set<string>()
const addPath = (v: unknown) => { if (typeof v === 'string' && v) blobs.add(v) }

/* Collect every blob pathname before deleting any row. */
if (doResearch) {
  for (const d of await sql`select id, answers from research_application_drafts where lower(email) = ${email}` as Row[]) {
    addPath(((d.answers ?? {}) as { transcript?: { blobPathname?: string } }).transcript?.blobPathname)
    for (const r of await sql`select blob_pathname from research_recommenders where draft_id = ${d.id}` as Row[]) addPath(r.blob_pathname)
  }
}
if (doPortal) {
  const drafts = only
    ? await sql`select answers from portal_drafts where lower(email) = ${email} and program = ${only}` as Row[]
    : await sql`select answers from portal_drafts where lower(email) = ${email}` as Row[]
  for (const d of drafts) {
    const files = ((d.answers ?? {}) as { files?: Record<string, { blobPathname?: string }> }).files ?? {}
    for (const f of Object.values(files)) addPath(f?.blobPathname)
  }
}
const docs = only
  ? await sql`select sd.blob_pathname from submission_documents sd join submissions s on s.id = sd.submission_id
              where lower(s.applicant_email) = ${email} and s.form_type = ${FORM_TYPE[only]}` as Row[]
  : await sql`select sd.blob_pathname from submission_documents sd join submissions s on s.id = sd.submission_id
              where lower(s.applicant_email) = ${email}` as Row[]
for (const d of docs) addPath(d.blob_pathname)

let removed = 0
for (const pathname of blobs) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) break
  try { await del(pathname); removed++ } catch (e) { console.warn(`  could not delete ${pathname}: ${(e as Error).message}`) }
}
console.log(`Files deleted from storage: ${removed} of ${blobs.size}`)

/* Rows. Deleting a draft cascades to its recommender; deleting a submission
   cascades to its documents and its typed application row. */
if (doResearch) {
  const d = await sql`delete from research_application_drafts where lower(email) = ${email} returning id` as Row[]
  await sql`delete from research_application_codes where lower(email) = ${email}`
  console.log(`Research drafts deleted: ${d.length}`)
}
if (doPortal) {
  const d = only
    ? await sql`delete from portal_drafts where lower(email) = ${email} and program = ${only} returning id` as Row[]
    : await sql`delete from portal_drafts where lower(email) = ${email} returning id` as Row[]
  if (only) await sql`delete from portal_codes where lower(email) = ${email} and program = ${only}`
  else await sql`delete from portal_codes where lower(email) = ${email}`
  console.log(`Portal drafts deleted: ${d.length}`)
}
const s = only
  ? await sql`delete from submissions where lower(applicant_email) = ${email} and form_type = ${FORM_TYPE[only]} returning reference_id` as Row[]
  : await sql`delete from submissions where lower(applicant_email) = ${email} returning reference_id` as Row[]
console.log(`Submissions deleted: ${s.length}${s.length ? ` (${s.map(x => x.reference_id).join(', ')})` : ''}`)
console.log(`Done. ${email} can start a new application.`)
