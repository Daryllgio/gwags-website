import 'server-only'
import { eq } from 'drizzle-orm'
import { networkAffiliationApplications, portalDrafts, scholarsApplications } from '@/lib/db/schema'
import { createSubmission, type DocumentInput } from '@/lib/db/submissions'
import { getResendClient, getFromAddress, escapeHtml, renderBrandedEmail } from '@/lib/mail'
import { getProgramsEmail } from '@/lib/emailRouting'
import { isScholarsApplicationOpen } from '@/lib/featureFlags'
import { getDialCode } from '@/lib/locations'
import type { PortalDraft } from './drafts'
import type { NetworkAnswers, PortalProgram, ScholarsAnswers } from './programs'
import { attachmentsFor, type StoredFile } from '@/lib/mailAttachments'
import { t, type Lang } from '@/lib/translations'
import { buildNotification, optLabel, optList, fileLine, notifyWords } from '@/lib/notificationEmail'
import { accommodationLines } from './accommodation'
import { SCHOLARS_REFERRAL_LABELS_FR, YEAR_OF_STUDY_LABELS_FR, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'

export const PROGRAM_CONFIG: Record<PortalProgram, { isOpen: () => boolean; name: { en: string; fr: string }; uploadFormType: string }> = {
  scholars: { isOpen: isScholarsApplicationOpen, name: { en: 'Gwags Scholars Program application', fr: 'candidature au programme Gwags Scholars' }, uploadFormType: 'scholars-application' },
  // Network now uses the one-page form at /network/join (it's an intake form, not a selective application), so its portal endpoints are closed.
  network: { isOpen: () => false, name: { en: 'Gwags Network application', fr: 'demande d’adhésion au Réseau Gwags' }, uploadFormType: 'network-affiliation' },
}

const docInput = (category: string, d: { blobPathname: string; originalFilename: string; mimeType: string; fileSize: number }): DocumentInput =>
  ({ category, originalFilename: d.originalFilename, blobPathname: d.blobPathname, mimeType: d.mimeType, fileSize: d.fileSize })
const withOther = (list: string[] = [], other?: string) => list.map(x => (x === 'Other' && other?.trim() ? `Other: ${other.trim()}` : x)).join(', ')
async function notify(subject: string, heading: string, replyTo: string, rows: [string, string][], files: StoredFile[] = []) {
  // The submission is already stored; an email failure must never undo it.
  try {
    const { text, html } = buildNotification('en', heading, [{ rows }])
    const { error } = await getResendClient().emails.send({
      from: getFromAddress(), to: getProgramsEmail(), replyTo, subject,
      // Uploaded files travel with the email so reviewers don't need Vercel access.
      attachments: await attachmentsFor(files),
      text, html,
    })
    if (error) console.error(`${heading}: notification email error`)
  } catch (err) {
    console.error(`${heading}: email step failed, submission already persisted:`, err instanceof Error ? err.message : 'unknown')
  }
}

/* Scholars notification, written in the language the application was filled
   in, with the portal's own step names and field labels in the portal's order
   (the same rows the applicant saw on the review page). */
async function notifyScholars(lang: Lang, email: string, a: ScholarsAnswers, transcript: StoredFile) {
  const fr = lang === 'fr'
  const s = t[lang].scholarsPortal
  const f = t[lang].scholarsApplicationPage
  const wd = notifyWords(lang)
  const i = a.applicantInfo ?? {}, e = a.education ?? {}, el = a.eligibility ?? {}, w = a.writtenResponse ?? {}
  const firstName = i.firstName!.trim(), lastName = i.lastName!.trim()
  const monthYear = (x?: string) => {
    if (!x || !/^\d{4}-\d{2}$/.test(x)) return x || wd.notProvided
    return new Date(`${x}-15T12:00:00Z`).toLocaleDateString(fr ? 'fr-FR' : 'en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' })
  }
  try {
    const attachments = await attachmentsFor([transcript])
    const { text, html } = buildNotification(lang, fr ? 'Candidature au programme Gwags Scholars' : 'Gwags Scholars Program Application', [
      { heading: s.steps.eligibility, rows: [
        [fr ? 'Conditions' : 'Conditions', fr ? 'Toutes les conditions confirmées' : 'All conditions confirmed'],
        [s.eligibility.programTypeLabel, (s.eligibility.programTypes as Record<string, string>)[el.programType ?? ''] ?? wd.notProvided],
        ...(el.programType === 'longCycle' ? [[s.eligibility.longCycleYearLabel, (s.eligibility.longCycleYears as Record<string, string>)[el.longCycleYear ?? ''] ?? wd.notProvided] as [string, string]] : []),
        [f.labels.referral, optList(el.referrals ?? [], lang, SCHOLARS_REFERRAL_LABELS_FR, el.referralOther)],
      ] },
      { heading: s.steps.applicantInfo, rows: [
        [f.labels.firstName, firstName],
        [f.labels.lastName, lastName],
        [f.labels.email, email],
        [f.labels.phone, i.phone!],
        [t[lang].portal.accommodation.heading, accommodationLines(i, r => optLabel(r, lang, CAMEROON_REGIONS_LABELS_FR)).join('\n') || wd.notProvided],
      ] },
      { heading: s.steps.education, rows: [
        [f.labels.university, e.university!],
        [f.labels.fieldOfStudy, e.fieldOfStudy!],
        [f.labels.yearOfStudy, optLabel(e.yearOfStudy!, lang, YEAR_OF_STUDY_LABELS_FR)],
        [fr ? 'Date de début' : 'Start Date', monthYear(e.startDate)],
        [fr ? 'Date prévue d’obtention du diplôme' : 'Expected Graduation Date', monthYear(e.endDate)],
        [fr ? 'Région' : 'Region', optLabel(e.region ?? '', lang, CAMEROON_REGIONS_LABELS_FR) || wd.notProvided],
        [fr ? 'Ville' : 'City', e.city?.trim() || wd.notProvided],
        [f.labels.transcript, fileLine(lang, transcript.originalFilename, attachments.length > 0, transcript.blobPathname)],
      ] },
      { heading: s.steps.writtenResponse, rows: [
        [s.written.title, w.text!.trim()],
        [s.written.ambassadorHeading, w.ambassadorInterest ? (fr ? 'Accepté' : 'Accepted') : (fr ? 'Non accepté' : 'Not accepted')],
      ] },
    ])
    const { error } = await getResendClient().emails.send({
      from: getFromAddress(), to: getProgramsEmail(), replyTo: email,
      subject: `${fr ? 'Candidature Gwags Scholars' : 'Scholars Program Application'} — ${firstName} ${lastName}`,
      attachments, text, html,
    })
    if (error) console.error('Scholars application: notification email error')
  } catch (err) {
    console.error('Scholars application: email step failed, submission already persisted:', err instanceof Error ? err.message : 'unknown')
  }
}

/* Applicant confirmation email: sent after the team notification succeeds.
   Failure is logged but never undoes the submission. */
async function confirmScholars(lang: Lang, email: string, firstName: string) {
  const fr = lang === 'fr'
  const subject = fr
    ? 'Candidature reçue : Programme Gwags Scholars 2027'
    : 'Application received: 2027 Gwags Scholars Program'
  const body = fr
    ? `<p style="margin:0 0 16px;">Cher / Chère ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis votre candidature au programme Gwags Scholars 2027. Votre dossier nous est bien parvenu.</p>
       <p style="margin:0 0 16px;">Apr\u00e8s la date limite du 31 mars 2027, notre comit\u00e9 de s\u00e9lection examinera l\u2019ensemble des candidatures. Nous vous communiquerons notre d\u00e9cision en mai 2027.</p>
       <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Global Impact Institution</p>`
    : `<p style="margin:0 0 16px;">Dear ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">Thank you for applying to the 2027 Gwags Scholars Program. We have received your application.</p>
       <p style="margin:0 0 16px;">Following the March 31, 2027 deadline, our selection committee will review all applications. You can expect to hear from us with a decision in May 2027.</p>
       <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
  try {
    await getResendClient().emails.send({
      from: getFromAddress(), to: email, subject,
      html: renderBrandedEmail(body, lang),
    })
  } catch (err) {
    console.error('Scholars confirmation email failed:', err instanceof Error ? err.message : 'unknown')
  }
}

/** Turns a complete draft into the permanent submission (same tables as the
 * original one-page forms) and marks the draft submitted. Returns null if a
 * concurrent request with the same idempotency key won the race. */
export async function persistPortalSubmission(program: PortalProgram, draft: PortalDraft, idempotencyKey: string, lang: Lang = 'en'): Promise<{ referenceId: string } | null> {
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
    if (result) await notifyScholars(lang, email, a, transcript)
    if (result) await confirmScholars(lang, email, firstName)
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
      ['Organization', o.orgName!], ['Year established', o.yearEstablished!],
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
