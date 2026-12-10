import 'server-only'
import { eq } from 'drizzle-orm'
import { networkAffiliationApplications, portalDrafts, scholarsApplications } from '@/lib/db/schema'
import { createSubmission, type DocumentInput } from '@/lib/db/submissions'
import { getResendClient, getFromAddress, escapeHtml, formatTimestamp } from '@/lib/mail'
import { getProgramsEmail } from '@/lib/emailRouting'
import { isScholarsApplicationOpen } from '@/lib/featureFlags'
import { getDialCode } from '@/lib/locations'
import type { PortalDraft } from './drafts'
import type { NetworkAnswers, PortalProgram, ScholarsAnswers } from './programs'
import { attachmentsFor, type StoredFile } from '@/lib/mailAttachments'

export const PROGRAM_CONFIG: Record<PortalProgram, { isOpen: () => boolean; name: { en: string; fr: string }; uploadFormType: string }> = {
  scholars: { isOpen: isScholarsApplicationOpen, name: { en: 'Gwags Scholars Program application', fr: 'candidature au programme Gwags Scholars' }, uploadFormType: 'scholars-application' },
  // Network now uses the one-page form at /network/join (it's an intake form, not a selective application), so its portal endpoints are closed.
  network: { isOpen: () => false, name: { en: 'Gwags Network application', fr: 'demande d’adhésion au Réseau Gwags' }, uploadFormType: 'network-affiliation' },
}

const docInput = (category: string, d: { blobPathname: string; originalFilename: string; mimeType: string; fileSize: number }): DocumentInput =>
  ({ category, originalFilename: d.originalFilename, blobPathname: d.blobPathname, mimeType: d.mimeType, fileSize: d.fileSize })
const withOther = (list: string[] = [], other?: string) => list.map(x => (x === 'Other' && other?.trim() ? `Other: ${other.trim()}` : x)).join(', ')
const html = (rows: [string, string][]) => rows.map(([k, v]) => `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v).replace(/\n/g, '<br>')}</p>`).join('\n')
const text = (rows: [string, string][]) => rows.map(([k, v]) => (v.includes('\n') ? `${k}:\n${v}` : `${k}: ${v}`)).join('\n')

async function notify(subject: string, heading: string, replyTo: string, rows: [string, string][], files: StoredFile[] = []) {
  // The submission is already stored; an email failure must never undo it.
  try {
    const { error } = await getResendClient().emails.send({
      from: getFromAddress(), to: getProgramsEmail(), replyTo, subject,
      // Uploaded files travel with the email so reviewers don't need Vercel access.
      attachments: await attachmentsFor(files),
      text: `${heading.toUpperCase()}\n\n${text(rows)}\n\nSubmitted: ${formatTimestamp()}`,
      html: `<h2>${escapeHtml(heading)}</h2>\n${html(rows)}\n<p style="color:#888;font-size:12px;">Submitted: ${formatTimestamp()}</p>`,
    })
    if (error) console.error(`${heading}: notification email error`)
  } catch (err) {
    console.error(`${heading}: email step failed, submission already persisted:`, err instanceof Error ? err.message : 'unknown')
  }
}

/** Turns a complete draft into the permanent submission (same tables as the
 * original one-page forms) and marks the draft submitted. Returns null if a
 * concurrent request with the same idempotency key won the race. */
export async function persistPortalSubmission(program: PortalProgram, draft: PortalDraft, idempotencyKey: string): Promise<{ referenceId: string } | null> {
  const email = draft.email
  let result: { id: string; referenceId: string } | null

  if (program === 'scholars') {
    const a = draft.answers as ScholarsAnswers
    const i = a.applicantInfo ?? {}, e = a.education ?? {}, el = a.eligibility ?? {}, w = a.writtenResponse ?? {}
    const transcript = a.files!.transcript!
    const firstName = i.firstName!.trim(), lastName = i.lastName!.trim()
    const referral = (el.referrals ?? []).join(', ')
    result = await createSubmission({
      formType: 'scholars_application', idempotencyKey,
      applicantName: `${firstName} ${lastName}`, applicantEmail: email,
      documents: [docInput('academic_transcript', transcript)],
      insertFormRow: async (tx, submissionId) => {
        await tx.insert(scholarsApplications).values({
          submissionId, firstName, lastName, phone: i.phone!.trim(), email,
          university: e.university!.trim(), fieldOfStudy: e.fieldOfStudy!.trim(), yearOfStudy: e.yearOfStudy!,
          writtenResponse: w.text!.trim(), referral, referralOther: el.referralOther?.trim() || null,
          ambassadorInterest: !!w.ambassadorInterest,
          startDate: e.startDate ?? null, graduationDate: e.endDate ?? null, region: e.region ?? null, city: e.city?.trim() || null,
        })
        await tx.update(portalDrafts).set({ status: 'submitted', submissionId, updatedAt: new Date() }).where(eq(portalDrafts.id, draft.id))
      },
    })
    if (result) await notify(`Scholars Program Application — ${firstName} ${lastName}`, 'Gwags Scholars Program Application', email, [
      ['Reference', result.referenceId], ['Name', `${firstName} ${lastName}`], ['Phone', i.phone!], ['Email', email],
      ['University', e.university!], ['Field of study', e.fieldOfStudy!], ['Current year of study', e.yearOfStudy!], ['Start date', e.startDate!], ['Projected graduation date', e.endDate!], ['Location', `${e.city}, ${e.region}`],
      ['How did you hear about this program', withOther(el.referrals, el.referralOther)],
      ['Interested in Gwags Ambassador role', w.ambassadorInterest ? 'Yes' : 'No'],
      ['Written response', w.text!], ['Academic transcript', `${transcript.originalFilename} (${transcript.blobPathname})`],
    ], [transcript])
  } else {
    const a = draft.answers as NetworkAnswers
    const o = a.organization ?? {}, c = a.contact ?? {}, b = a.about ?? {}
    const legalDoc = o.legalStatus === 'yes' ? a.files?.legalDoc : undefined
    const contactPhone = `${getDialCode(c.phoneCountry || 'Cameroon')} ${c.phone!.trim()}`.trim()
    const orgPhone = o.orgPhone?.trim() ? `${getDialCode(o.orgPhoneCountry || 'Cameroon')} ${o.orgPhone.trim()}`.trim() : null
    const socialMedia = (o.socialMedia ?? []).filter(r => r.platform && r.url).slice(0, 4)
    const sectors = o.sectors ?? []
    result = await createSubmission({
      formType: 'network_affiliation', idempotencyKey,
      applicantName: `${c.firstName!.trim()} ${c.lastName!.trim()}`, applicantEmail: email,
      documents: legalDoc ? [docInput('legal_status_proof', legalDoc)] : [],
      socialLinks: socialMedia,
      insertFormRow: async (tx, submissionId) => {
        await tx.insert(networkAffiliationApplications).values({
          submissionId, orgName: o.orgName!.trim(), yearEstablished: parseInt(o.yearEstablished!, 10),
          country: o.country!, region: o.region!, city: o.city!.trim(), sectors,
          sectorOther: sectors.includes('Other') ? (o.sectorOther?.trim() || null) : null,
          legalStatus: o.legalStatus!, orgEmail: o.orgEmail?.trim() || null, orgPhone, website: o.website?.trim() || null,
          contactFirstName: c.firstName!.trim(), contactLastName: c.lastName!.trim(), contactRole: c.role!.trim(),
          contactEmail: email, contactPhone, teamSize: o.teamSize!,
          q1: b.q1!.trim(), q2: b.q2!.trim(), q3: b.q3!.trim(),
          referral: (b.referrals ?? []).join(', ') || null, referralOther: b.referralOther?.trim() || null,
        })
        await tx.update(portalDrafts).set({ status: 'submitted', submissionId, updatedAt: new Date() }).where(eq(portalDrafts.id, draft.id))
      },
    })
    if (result) await notify(`Network Affiliation Submission — ${o.orgName}`, 'Network Affiliation Submission', email, [
      ['Reference', result.referenceId], ['Organization', o.orgName!], ['Year established', o.yearEstablished!],
      ['Country', o.country!], ['Region/State', o.region!], ['City', o.city!], ['Sector(s)', withOther(sectors, o.sectorOther)],
      ['Holds legal status', o.legalStatus === 'yes' ? 'Yes' : 'No'], ['Organization email', o.orgEmail || 'Not provided'],
      ['Organization phone', orgPhone || 'Not provided'], ['Website', o.website || 'Not provided'],
      ['Social media', socialMedia.length ? socialMedia.map(r => `${r.platform}: ${r.url}`).join('\n') : 'Not provided'],
      ['Contact', `${c.firstName} ${c.lastName} (${c.role})`], ['Contact email', email], ['Contact phone', contactPhone],
      ['Organization size', o.teamSize!], ['Mission and core activities', b.q1!], ['Communities/populations served', b.q2!],
      ['Why join the network', b.q3!], ['How did you hear about the network', withOther(b.referrals, b.referralOther)],
      ['Legal status document', legalDoc ? `${legalDoc.originalFilename} (${legalDoc.blobPathname})` : 'Not uploaded'],
    ], legalDoc ? [legalDoc] : [])
  }
  return result ? { referenceId: result.referenceId } : null
}
