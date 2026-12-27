import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress, escapeHtml, renderBrandedEmail } from '@/lib/mail'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { uploadFormFile, deleteFormFile } from '@/lib/formUploads'
import { getProgramsEmail } from '@/lib/emailRouting'
import { createSubmission, findSubmissionByIdempotencyKey, DocumentInput } from '@/lib/db/submissions'
import { volunteerSubmissions } from '@/lib/db/schema'
import { attachmentsFor } from '@/lib/mailAttachments'
import { t } from '@/lib/translations'
import { regionLabel } from '@/lib/regionLabels'
import { buildNotification, optLabel, optList, fileLine, notifyWords, asLang, type Row } from '@/lib/notificationEmail'
import { COUNTRY_LABELS_FR } from '@/lib/countries'
import {
  VOLUNTEER_GENDER_LABELS_FR, VOLUNTEER_STATUS_LABELS_FR, VOLUNTEER_AVAILABILITY_LABELS_FR,
  VOLUNTEER_REFERRAL_LABELS_FR, VOLUNTEER_SKILL_LABELS_FR,
} from '@/lib/formOptions'
import { VOLUNTEER_LANGUAGE_LABELS_FR } from '@/lib/languages'

const FORM_TYPE = 'volunteer'
const MAX_CV_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB — larger than the shared 5 MB default

// DISABLED — confirmation emails not yet polished
// const CONFIRMATION_COPY: Record<string, { subject: string; body: string }> = {
//   en: {
//     subject: 'Your Gwags volunteer application has been received',
//     body: 'Your application has been received. You will receive an email confirmation shortly.',
//   },
//   fr: {
//     subject: 'Votre candidature de bénévolat Gwags a été reçue',
//     body: 'Votre candidature a bien été reçue. Un courriel de confirmation vous sera envoyé sous peu.',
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
    const firstName = cleanText(formData.get('firstName'), 100)
    const lastName = cleanText(formData.get('lastName'), 100)
    const ageConfirmed = formData.get('ageConfirmed') === 'true'
    const gender = cleanText(formData.get('gender'), 50)
    const email = cleanText(formData.get('email'), 200)
    const phone = cleanText(formData.get('phone'), 40)
    const country = cleanText(formData.get('country'), 100)
    const region = cleanText(formData.get('region'), 150)
    const city = cleanText(formData.get('city'), 100)
    const currentStatus = cleanText(formData.get('currentStatus'), 50)
    const fieldOrProfession = cleanText(formData.get('fieldOrProfession'), 200)
    const availability = cleanText(formData.get('availability'), 50)
    const skillsOther = cleanText(formData.get('skillsOther'), 200)
    const referral = cleanText(formData.get('referral'), 50)
    const referralOther = cleanText(formData.get('referralOther'), 150)

    const languages = parseJsonArray(formData.get('languages')).filter((s): s is string => typeof s === 'string')
    const skills = parseJsonArray(formData.get('skills')).filter((s): s is string => typeof s === 'string')

    // fieldOrProfession is the single conditional field below Current Status
    // (Field of Study / Job Title / Occupation / Please Specify) — required
    // for every status except Unemployed, which has no conditional field.
    if (
      !firstName || !lastName || !ageConfirmed || !gender || !email || !phone ||
      !country || !region || !city || !currentStatus ||
      (currentStatus !== 'Unemployed' && !fieldOrProfession) ||
      languages.length === 0 || skills.length === 0 || !availability || !referral
    ) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }

    // Idempotency check happens before any upload, so a retried/duplicated
    // submit request never re-uploads to Blob.
    const existing = await findSubmissionByIdempotencyKey(idempotencyKey)
    if (existing) {
      return NextResponse.json({ ok: true, referenceId: existing.referenceId })
    }

    const cvFile = formData.get('cv')
    if (!(cvFile instanceof File) || cvFile.size === 0) {
      return NextResponse.json({ error: 'CV or résumé is required' }, { status: 400 })
    }

    const uploadResult = await uploadFormFile(FORM_TYPE, cvFile, MAX_CV_SIZE_BYTES)
    if (!uploadResult.ok) {
      const httpStatus = uploadResult.code === 'storage_failure' ? 500 : 400
      return NextResponse.json({ error: uploadResult.message, code: uploadResult.code }, { status: httpStatus })
    }
    uploadedPathname = uploadResult.pathname

    const documents: DocumentInput[] = [{
      category: 'cv_resume',
      originalFilename: cvFile.name,
      blobPathname: uploadResult.pathname,
      mimeType: cvFile.type,
      fileSize: cvFile.size,
    }]

    let result
    try {
      result = await createSubmission({
        formType: 'volunteer_submission',
        idempotencyKey,
        applicantName: `${firstName} ${lastName}`,
        applicantEmail: email,
        documents,
        insertFormRow: async (tx, submissionId) => {
          await tx.insert(volunteerSubmissions).values({
            submissionId,
            firstName, lastName,
            ageConfirmed,
            gender, email, phone,
            country, region, city,
            currentStatus,
            fieldOrProfession: fieldOrProfession || null,
            languages,
            skills,
            skillsOther: skills.includes('Other') ? (skillsOther || null) : null,
            availability,
            referral,
            referralOther: referral === 'Other' ? (referralOther || null) : null,
          })
        },
      })
    } catch (dbErr) {
      if (uploadedPathname) await deleteFormFile(uploadedPathname).catch(() => {})
      console.error('Volunteer application DB persistence error:', dbErr instanceof Error ? dbErr.message : 'unknown')
      return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
    }

    if (!result) {
      // Idempotency race: a concurrent request with the same key already
      // committed. Our upload is redundant — clean it up and return success.
      if (uploadedPathname) await deleteFormFile(uploadedPathname).catch(() => {})
      const raced = await findSubmissionByIdempotencyKey(idempotencyKey)
      return NextResponse.json({ ok: true, referenceId: raced?.referenceId })
    }

    // From here on, the application is durably persisted. Email failures are
    // notification-only problems — log them, never undo the submission.
    try {
      // The email is written in the language the form was filled in, with the
      // form's own labels, sections and option wording.
      const L = t[lang].volunteerApplicationPage
      const fr = lang === 'fr'
      const conditionalFieldLabel =
        currentStatus === 'Student' ? L.fieldOfStudyLabel
        : currentStatus === 'Employed' ? L.jobTitleLabel
        : currentStatus === 'Self-employed' ? L.occupationLabel
        : currentStatus === 'Other' ? L.pleaseSpecifyLabel
        : null

      const attachments = await attachmentsFor(documents)

      const { text, html } = buildNotification(lang, fr ? 'Candidature bénévole Gwags' : 'Gwags Volunteer Application', [
        { heading: L.aboutSectionHeading, rows: [
          [L.labels.firstName, firstName],
          [L.labels.lastName, lastName],
          [L.labels.gender, optLabel(gender, lang, VOLUNTEER_GENDER_LABELS_FR)],
          [L.labels.email, email],
          [L.labels.phone, phone],
          [L.labels.country, optLabel(country, lang, COUNTRY_LABELS_FR)],
          [L.labels.region, regionLabel(country, region, lang)],
          [L.labels.city, city],
        ] },
        { heading: L.backgroundSectionHeading, rows: [
          [L.labels.currentStatus, optLabel(currentStatus, lang, VOLUNTEER_STATUS_LABELS_FR)],
          ...(conditionalFieldLabel ? [[conditionalFieldLabel, fieldOrProfession] as Row] : []),
          [L.labels.languages, optList(languages, lang, VOLUNTEER_LANGUAGE_LABELS_FR)],
        ] },
        { heading: L.volunteeringSectionHeading, rows: [
          [L.labels.skills, optList(skills, lang, VOLUNTEER_SKILL_LABELS_FR, skillsOther)],
          [L.labels.availability, optLabel(availability, lang, VOLUNTEER_AVAILABILITY_LABELS_FR)],
        ] },
        { heading: L.additionalInfoSectionHeading, rows: [
          [L.labels.cv, fileLine(lang, cvFile.name, attachments.length > 0, uploadResult.pathname)],
          [L.labels.referral, optList([referral], lang, VOLUNTEER_REFERRAL_LABELS_FR, referralOther)],
          [L.ageConfirmLabel, notifyWords(lang).yes],
        ] },
      ])

      const resend = getResendClient()

      const { error: adminError } = await resend.emails.send({
        from: getFromAddress(),
        to: getProgramsEmail(),
        replyTo: email,
        subject: `${fr ? 'Candidature bénévole' : 'Volunteer Application'} — ${firstName} ${lastName}`,
        attachments,
        text,
        html,
      })
      if (adminError) console.error('Volunteer application notification email error')

      // Confirmation email to the applicant
      try {
        const cfSubject = fr
          ? 'Candidature re\u00e7ue\u00a0: Programme de b\u00e9n\u00e9volat Gwags'
          : 'Application received: Gwags Volunteer Program'
        const cfBody = fr
          ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(firstName)},</p>
             <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis votre candidature pour devenir b\u00e9n\u00e9vole chez Gwags. Votre dossier nous est bien parvenu.</p>
             <p style="margin:0 0 16px;">Notre \u00e9quipe l\u2019examinera et vous contactera par e-mail concernant d\u2019\u00e9ventuelles opportunit\u00e9s correspondant \u00e0 votre profil et \u00e0 vos disponibilit\u00e9s.</p>
             <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Cordialement,</p>
             <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Institution d\u2019Impact Global</p>`
          : `<p style="margin:0 0 16px;">Dear ${escapeHtml(firstName)},</p>
             <p style="margin:0 0 16px;">Thank you for submitting your application to volunteer at Gwags. We have received your application.</p>
             <p style="margin:0 0 16px;">Our team will review it and contact you by email regarding potential opportunities that align with your profile and availability.</p>
             <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Sincerely,</p>
             <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
        await resend.emails.send({
          from: getFromAddress(), to: email, subject: cfSubject,
          html: renderBrandedEmail(cfBody, fr ? 'fr' : 'en'),
        })
      } catch (cfErr) {
        console.error('Volunteer confirmation email failed:', cfErr instanceof Error ? cfErr.message : 'unknown')
      }
    } catch (emailErr) {
      console.error('Volunteer application: email step failed, submission already persisted:', emailErr instanceof Error ? emailErr.message : 'unknown')
    }

    return NextResponse.json({ ok: true, referenceId: result.referenceId })
  } catch (err) {
    if (uploadedPathname) {
      await deleteFormFile(uploadedPathname).catch(() => {})
    }
    console.error('Volunteer application API error:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
  }
}
