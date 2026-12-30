import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress, escapeHtml, renderBrandedEmail } from '@/lib/mail'
import { t } from '@/lib/translations'
import { regionLabel } from '@/lib/regionLabels'
import { buildNotification, optLabel, optList, fileLine, notifyWords, asLang, type Row } from '@/lib/notificationEmail'
import { COUNTRY_LABELS_FR } from '@/lib/countries'
import { FUND_SECTOR_LABELS_FR, NETWORK_REFERRAL_LABELS_FR } from '@/lib/formOptions'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { uploadFormFile, deleteFormFile } from '@/lib/formUploads'
import { getProgramsEmail } from '@/lib/emailRouting'
import { createSubmission, findSubmissionByIdempotencyKey, DocumentInput, SocialLinkInput } from '@/lib/db/submissions'
import { networkAffiliationApplications } from '@/lib/db/schema'
import { attachmentsFor } from '@/lib/mailAttachments'

const FORM_TYPE = 'network-affiliation'

// DISABLED — confirmation emails not yet polished
// const CONFIRMATION_COPY: Record<string, { subject: string; body: string }> = {
//   en: {
//     subject: 'Your Gwags network affiliation submission has been received',
//     body: 'Your submission has been received. You will receive an email confirmation shortly.',
//   },
//   fr: {
//     subject: "Votre soumission d'affiliation au réseau Gwags a été reçue",
//     body: 'Votre soumission a bien été reçue. Un courriel de confirmation vous sera envoyé sous peu.',
//   },
// }

function parseJsonArray(value: FormDataEntryValue | null): unknown[] {
  if (typeof value !== 'string') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function POST(req: NextRequest) {
  let uploadedPathname: string | null = null

  try {
    if (isRateLimited(getClientIp(req))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
    }

    const formData = await req.formData()

    if (typeof formData.get('honeypot') === 'string' && (formData.get('honeypot') as string).trim().length > 0) {
      return NextResponse.json({ ok: true })
    }

    const idempotencyKey = cleanText(formData.get('idempotencyKey'), 200)
    if (!idempotencyKey) {
      return NextResponse.json({ error: 'Missing idempotency key' }, { status: 400 })
    }

    const lang = asLang(formData.get('lang'))
    const orgName = cleanText(formData.get('orgName'), 200)
    const yearEstablished = cleanText(formData.get('yearEstablished'), 10)
    const country = cleanText(formData.get('country'), 100)
    const region = cleanText(formData.get('region'), 150)
    const city = cleanText(formData.get('city'), 100)
    const sectorOther = cleanText(formData.get('sectorOther'), 150)
    const legalStatus = cleanText(formData.get('legalStatus'), 50)
    const orgEmail = cleanText(formData.get('orgEmail'), 200)
    const orgPhone = cleanText(formData.get('orgPhone'), 40)
    const website = cleanText(formData.get('website'), 200)
    const contactFirstName = cleanText(formData.get('contactFirstName'), 100)
    const contactLastName = cleanText(formData.get('contactLastName'), 100)
    const contactRole = cleanText(formData.get('contactRole'), 150)
    const contactEmail = cleanText(formData.get('contactEmail'), 200)
    const contactPhone = cleanText(formData.get('contactPhone'), 40)
    const teamSize = cleanText(formData.get('teamSize'), 20)
    const q1 = cleanText(formData.get('q1'), 3000)
    const q2 = cleanText(formData.get('q2'), 2000)
    const q3 = cleanText(formData.get('q3'), 3000)
    const referral = cleanText(formData.get('referral'), 50)
    const referralOther = cleanText(formData.get('referralOther'), 150)

    const sectors = parseJsonArray(formData.get('sectors')).filter((s): s is string => typeof s === 'string')
    const socialMediaRaw = parseJsonArray(formData.get('socialMedia'))
    const socialMedia = socialMediaRaw
      .filter((r): r is { platform: string; url: string } =>
        typeof r === 'object' && r !== null &&
        typeof (r as Record<string, unknown>).platform === 'string' &&
        typeof (r as Record<string, unknown>).url === 'string')
      .slice(0, 4)

    if (
      !orgName || !yearEstablished || !country || !region || !city || sectors.length === 0 ||
      !legalStatus || !contactFirstName || !contactLastName || !contactRole || !contactEmail || !contactPhone ||
      !teamSize || !q1 || !q2 || !q3
    ) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!isValidEmail(contactEmail)) {
      return NextResponse.json({ error: 'Invalid contact email address' }, { status: 400 })
    }
    if (orgEmail && !isValidEmail(orgEmail)) {
      return NextResponse.json({ error: 'Invalid organization email address' }, { status: 400 })
    }
    const yearEstablishedNum = parseInt(yearEstablished, 10)
    if (!Number.isFinite(yearEstablishedNum)) {
      return NextResponse.json({ error: 'Invalid numeric field' }, { status: 400 })
    }

    // Idempotency check happens before any upload, so a retried/duplicated
    // submit request never re-uploads to Blob.
    const existing = await findSubmissionByIdempotencyKey(idempotencyKey)
    if (existing) {
      return NextResponse.json({ ok: true, referenceId: existing.referenceId })
    }

    const needsLegalDoc = legalStatus === 'yes'
    let legalDocFile: File | null = null
    let legalDocPathname = ''
    if (needsLegalDoc) {
      const f = formData.get('legalDoc')
      if (!(f instanceof File) || f.size === 0) {
        return NextResponse.json({ error: 'Legal status document is required' }, { status: 400 })
      }
      legalDocFile = f
      const uploadResult = await uploadFormFile(FORM_TYPE, f)
      if (!uploadResult.ok) {
        return NextResponse.json({ error: uploadResult.message, code: uploadResult.code }, { status: uploadResult.code === 'storage_failure' ? 500 : 400 })
      }
      uploadedPathname = uploadResult.pathname
      legalDocPathname = uploadResult.pathname
    }

    const documents: DocumentInput[] = legalDocFile
      ? [{
        category: 'legal_status_proof',
        originalFilename: legalDocFile.name,
        blobPathname: legalDocPathname,
        mimeType: legalDocFile.type,
        fileSize: legalDocFile.size,
      }]
      : []
    const socialLinks: SocialLinkInput[] = socialMedia

    let result
    try {
      result = await createSubmission({
        formType: 'network_affiliation',
        idempotencyKey,
        applicantName: `${contactFirstName} ${contactLastName}`,
        applicantEmail: contactEmail,
        documents,
        socialLinks,
        insertFormRow: async (tx, submissionId) => {
          await tx.insert(networkAffiliationApplications).values({
            submissionId,
            orgName,
            yearEstablished: yearEstablishedNum,
            country, region, city,
            sectors,
            sectorOther: sectors.includes('Other') ? (sectorOther || null) : null,
            legalStatus,
            orgEmail: orgEmail || null,
            orgPhone: orgPhone || null,
            website: website || null,
            contactFirstName, contactLastName, contactRole, contactEmail, contactPhone,
            teamSize,
            q1, q2, q3,
            referral: referral || null,
            referralOther: referralOther || null,
          })
        },
      })
    } catch (dbErr) {
      if (uploadedPathname) await deleteFormFile(uploadedPathname).catch(() => {})
      console.error('Network affiliation DB persistence error:', dbErr instanceof Error ? dbErr.message : 'unknown')
      return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
    }

    if (!result) {
      if (uploadedPathname) await deleteFormFile(uploadedPathname).catch(() => {})
      const raced = await findSubmissionByIdempotencyKey(idempotencyKey)
      return NextResponse.json({ ok: true, referenceId: raced?.referenceId })
    }

    // From here on, the application is durably persisted. Email failures are
    // notification-only problems — log them, never undo the submission.
    try {
      // Written in the language the form was filled in, with the form's
      // labels, sections and option wording, in the form's order.
      const L = t[lang].networkJoinPage
      const fr = lang === 'fr'
      const w = notifyWords(lang)
      const attachments = await attachmentsFor(documents)

      const { text, html } = buildNotification(lang, fr ? "Demande d'adhésion au Réseau Gwags" : 'Network Affiliation Submission', [
        { heading: L.orgSectionHeading, rows: [
          [L.labels.orgName, orgName],
          [L.labels.yearEstablished, yearEstablished],
          [L.labels.country, optLabel(country, lang, COUNTRY_LABELS_FR)],
          [L.labels.region, regionLabel(country, region, lang)],
          [L.labels.city, city],
          [L.labels.teamSize, teamSize],
          [L.labels.sector, optList(sectors, lang, FUND_SECTOR_LABELS_FR, sectorOther)],
          [L.labels.legalStatusQuestion, legalStatus === 'yes' ? w.yes : w.no],
          ...(legalDocFile
            ? [[fr ? 'Document de statut juridique' : 'Legal status document', fileLine(lang, legalDocFile.name, attachments.length > 0, legalDocPathname)] as Row]
            : []),
          [L.labels.orgEmail, orgEmail || w.notProvided],
          [L.labels.orgPhone, orgPhone || w.notProvided],
          [L.labels.website, website || w.notProvided],
          [L.labels.socialMedia, socialMedia.length > 0 ? socialMedia.map(r => `${r.platform}: ${r.url}`).join('\n') : w.notProvided],
        ] },
        { heading: L.contactSectionHeading, rows: [
          [L.labels.contactFirstName, contactFirstName],
          [L.labels.contactLastName, contactLastName],
          [L.labels.contactRole, contactRole],
          [L.labels.contactPhone, contactPhone],
          [L.labels.contactEmail, contactEmail],
        ] },
        { heading: L.orgProfileSectionHeading, rows: [
          [L.labels.q1, q1],
          [L.labels.q2, q2],
          [L.labels.q3, q3],
        ] },
        { heading: L.additionalInfoHeading, rows: [
          [L.labels.referral, referral ? optList([referral], lang, NETWORK_REFERRAL_LABELS_FR, referralOther) : w.notProvided],
        ] },
      ])

      const resend = getResendClient()

      const { error: adminError } = await resend.emails.send({
        from: getFromAddress(),
        to: getProgramsEmail(),
        replyTo: contactEmail,
        subject: `${fr ? "Demande d'adhésion au Réseau Gwags" : 'Network Affiliation Submission'} — ${orgName}`,
        attachments,
        text,
        html,
      })
      if (adminError) console.error('Network affiliation notification email error')

      // Confirmation email to the applicant
      try {
        const cfSubject = fr
          ? 'Demande d\u2019affiliation re\u00e7ue\u00a0: R\u00e9seau Gwags'
          : 'Affiliation request received: Gwags Network'
        const cfBody = fr
          ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(contactFirstName)},</p>
             <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis une demande d\u2019affiliation pour que ${escapeHtml(orgName)} rejoigne le R\u00e9seau Gwags. Nous avons bien re\u00e7u la demande.</p>
             <p style="margin:0 0 16px;">Notre \u00e9quipe l\u2019examinera au regard de nos crit\u00e8res d\u2019affiliation et vous contactera d\u00e8s qu\u2019une d\u00e9cision aura \u00e9t\u00e9 prise.</p>
             <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Cordialement,</p>
             <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Global Impact Institution</p>`
          : `<p style="margin:0 0 16px;">Dear ${escapeHtml(contactFirstName)},</p>
             <p style="margin:0 0 16px;">Thank you for submitting an affiliation request for ${escapeHtml(orgName)} to join the Gwags Network. We have received the request.</p>
             <p style="margin:0 0 16px;">Our team will review it against our affiliation criteria and contact you once a decision has been made.</p>
             <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Sincerely,</p>
             <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
        await resend.emails.send({
          from: getFromAddress(), to: contactEmail, subject: cfSubject,
          html: renderBrandedEmail(cfBody, fr ? 'fr' : 'en'),
        })
      } catch (cfErr) {
        console.error('Network affiliation confirmation email failed:', cfErr instanceof Error ? cfErr.message : 'unknown')
      }
    } catch (emailErr) {
      console.error('Network affiliation: email step failed, submission already persisted:', emailErr instanceof Error ? emailErr.message : 'unknown')
    }

    return NextResponse.json({ ok: true, referenceId: result.referenceId })
  } catch (err) {
    if (uploadedPathname) {
      await deleteFormFile(uploadedPathname).catch(() => {})
    }
    console.error('Network affiliation API error:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
  }
}
