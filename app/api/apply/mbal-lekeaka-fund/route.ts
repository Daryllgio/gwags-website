import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress, escapeHtml, renderBrandedEmail, frDe } from '@/lib/mail'
import { t } from '@/lib/translations'
import { regionLabel } from '@/lib/regionLabels'
import { buildNotification, optLabel, optList, fileLine, dateLabel, notifyWords, asLang, type Row } from '@/lib/notificationEmail'
import { COUNTRY_LABELS_FR } from '@/lib/countries'
import { FUND_SECTOR_LABELS_FR, FUND_REFERRAL_LABELS_FR } from '@/lib/formOptions'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { uploadFormFile, deleteFormFile, UploadFormFileResult } from '@/lib/formUploads'
import { getProgramsEmail } from '@/lib/emailRouting'
import { createSubmission, findSubmissionByIdempotencyKey, DocumentInput, SocialLinkInput } from '@/lib/db/submissions'
import { mbalLekeakaFundApplications } from '@/lib/db/schema'
import { attachmentsFor } from '@/lib/mailAttachments'

const FORM_TYPE = 'mbal-lekeaka-fund-application'

// DISABLED — confirmation emails not yet polished
// const CONFIRMATION_COPY: Record<string, { subject: string; body: string }> = {
//   en: {
//     subject: 'Your Mbal Lekeaka Fund application has been received',
//     body: 'Your application has been received. You will receive an email confirmation shortly.',
//   },
//   fr: {
//     subject: 'Votre candidature au Fonds Mbal Lekeaka a été reçue',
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
  const uploadedPathnames: string[] = []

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
    const hasLegalStatus = cleanText(formData.get('hasLegalStatus'), 10)
    const website = cleanText(formData.get('website'), 200)
    const contactFirstName = cleanText(formData.get('contactFirstName'), 100)
    const contactLastName = cleanText(formData.get('contactLastName'), 100)
    const contactRole = cleanText(formData.get('contactRole'), 150)
    const contactPhone = cleanText(formData.get('contactPhone'), 40)
    const contactEmail = cleanText(formData.get('contactEmail'), 200)
    const projectTitle = cleanText(formData.get('projectTitle'), 200)
    const projectCountry = cleanText(formData.get('projectCountry'), 100)
    const projectRegion = cleanText(formData.get('projectRegion'), 150)
    const projectCity = cleanText(formData.get('projectCity'), 100)
    const targetBeneficiaries = cleanText(formData.get('targetBeneficiaries'), 300)
    const estimatedBeneficiaries = cleanText(formData.get('estimatedBeneficiaries'), 20)
    const startDate = cleanText(formData.get('startDate'), 10)
    const endDate = cleanText(formData.get('endDate'), 10)
    const totalBudget = cleanText(formData.get('totalBudget'), 100)
    const amountRequested = cleanText(formData.get('amountRequested'), 100)
    const q1 = cleanText(formData.get('q1'), 3000)
    const q2 = cleanText(formData.get('q2'), 5000)
    const q3 = cleanText(formData.get('q3'), 2000)
    const q4 = cleanText(formData.get('q4'), 2000)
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
      !hasLegalStatus || !contactFirstName || !contactLastName || !contactRole || !contactPhone || !contactEmail ||
      !projectTitle || !projectCountry || !projectRegion || !projectCity || !targetBeneficiaries ||
      !estimatedBeneficiaries || !startDate || !endDate || !totalBudget || !amountRequested || !q1 || !q2 || !q3 || !referral
    ) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!isValidEmail(contactEmail)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }
    if (endDate < startDate) {
      return NextResponse.json({ error: 'The proposed end date must be after the proposed start date.' }, { status: 400 })
    }
    const yearEstablishedNum = parseInt(yearEstablished, 10)
    const estimatedBeneficiariesNum = parseInt(estimatedBeneficiaries, 10)
    if (!Number.isFinite(yearEstablishedNum) || !Number.isFinite(estimatedBeneficiariesNum)) {
      return NextResponse.json({ error: 'Invalid numeric field' }, { status: 400 })
    }

    // Idempotency check happens before any upload, so a retried/duplicated
    // submit request never re-uploads to Blob.
    const existing = await findSubmissionByIdempotencyKey(idempotencyKey)
    if (existing) {
      return NextResponse.json({ ok: true, referenceId: existing.referenceId })
    }

    let legalDocResult: UploadFormFileResult | null = null
    let legalDocFile: File | null = null
    if (hasLegalStatus === 'yes') {
      const f = formData.get('legalDoc')
      if (!(f instanceof File) || f.size === 0) {
        return NextResponse.json({ error: 'Legal status document is required' }, { status: 400 })
      }
      legalDocFile = f
      legalDocResult = await uploadFormFile(FORM_TYPE, f)
      if (!legalDocResult.ok) {
        return NextResponse.json({ error: legalDocResult.message, code: legalDocResult.code }, { status: legalDocResult.code === 'storage_failure' ? 500 : 400 })
      }
      uploadedPathnames.push(legalDocResult.pathname)
    }

    const budgetFile = formData.get('detailedBudget')
    if (!(budgetFile instanceof File) || budgetFile.size === 0) {
      return NextResponse.json({ error: 'Detailed budget is required' }, { status: 400 })
    }
    const budgetResult = await uploadFormFile(FORM_TYPE, budgetFile)
    if (!budgetResult.ok) {
      for (const p of uploadedPathnames) await deleteFormFile(p).catch(() => {})
      return NextResponse.json({ error: budgetResult.message, code: budgetResult.code }, { status: budgetResult.code === 'storage_failure' ? 500 : 400 })
    }
    uploadedPathnames.push(budgetResult.pathname)

    const documents: DocumentInput[] = []
    if (legalDocFile && legalDocResult?.ok) {
      documents.push({
        category: 'legal_status_proof',
        originalFilename: legalDocFile.name,
        blobPathname: legalDocResult.pathname,
        mimeType: legalDocFile.type,
        fileSize: legalDocFile.size,
      })
    }
    documents.push({
      category: 'detailed_budget',
      originalFilename: budgetFile.name,
      blobPathname: budgetResult.pathname,
      mimeType: budgetFile.type,
      fileSize: budgetFile.size,
    })
    const socialLinks: SocialLinkInput[] = socialMedia

    let result
    try {
      result = await createSubmission({
        formType: 'mbal_lekeaka_fund_application',
        idempotencyKey,
        applicantName: `${contactFirstName} ${contactLastName}`,
        applicantEmail: contactEmail,
        documents,
        socialLinks,
        insertFormRow: async (tx, submissionId) => {
          await tx.insert(mbalLekeakaFundApplications).values({
            submissionId,
            orgName,
            yearEstablished: yearEstablishedNum,
            country, region, city,
            sectors,
            sectorOther: sectors.includes('Other') ? (sectorOther || null) : null,
            hasLegalStatus: hasLegalStatus === 'yes',
            website: website || null,
            contactFirstName, contactLastName, contactRole, contactPhone, contactEmail,
            projectTitle, projectCountry, projectRegion, projectCity,
            targetBeneficiaries,
            estimatedBeneficiaries: estimatedBeneficiariesNum,
            startDate, endDate, totalBudget, amountRequested,
            q1, q2, q3,
            q4: q4 || null,
            referral,
            referralOther: referralOther || null,
          })
        },
      })
    } catch (dbErr) {
      for (const p of uploadedPathnames) await deleteFormFile(p).catch(() => {})
      console.error('Mbal Lekeaka application DB persistence error:', dbErr instanceof Error ? dbErr.message : 'unknown')
      return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
    }

    if (!result) {
      for (const p of uploadedPathnames) await deleteFormFile(p).catch(() => {})
      const raced = await findSubmissionByIdempotencyKey(idempotencyKey)
      return NextResponse.json({ ok: true, referenceId: raced?.referenceId })
    }

    // From here on, the application is durably persisted. Email failures are
    // notification-only problems — log them, never undo the submission.
    try {
      // Written in the language the form was filled in, with the form's
      // labels, sections and option wording, in the form's order.
      const L = t[lang].mbalLekeakaApplicationPage
      const fr = lang === 'fr'
      const w = notifyWords(lang)
      const attachments = await attachmentsFor(documents)
      const isAttached = (name: string) => attachments.some(a => a.filename === name)

      const { text, html } = buildNotification(lang, fr ? 'Candidature au Fonds Mbal Lekeaka' : 'Mbal Lekeaka Fund Application', [
        { heading: L.orgSectionHeading, rows: [
          [L.labels.orgName, orgName],
          [L.labels.yearEstablished, yearEstablished],
          [L.labels.country, optLabel(country, lang, COUNTRY_LABELS_FR)],
          [L.labels.region, regionLabel(country, region, lang)],
          [L.labels.city, city],
          [L.labels.sector, optList(sectors, lang, FUND_SECTOR_LABELS_FR, sectorOther)],
          [L.labels.legalStatusQuestion, hasLegalStatus === 'yes' ? w.yes : w.no],
          ...(legalDocFile && legalDocResult?.ok
            ? [[fr ? 'Document de statut juridique' : 'Legal status document', fileLine(lang, legalDocFile.name, isAttached(legalDocFile.name), legalDocResult.pathname)] as Row]
            : []),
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
        { heading: L.projectSectionHeading, rows: [
          [L.labels.projectTitle, projectTitle],
          [L.labels.projectCountry, optLabel(projectCountry, lang, COUNTRY_LABELS_FR)],
          [L.labels.projectRegion, regionLabel(projectCountry, projectRegion, lang)],
          [L.labels.projectCity, projectCity],
          [L.labels.targetBeneficiaries, targetBeneficiaries],
          [L.labels.estimatedBeneficiaries, estimatedBeneficiaries],
          [L.labels.startDate, dateLabel(startDate, lang)],
          [L.labels.endDate, dateLabel(endDate, lang)],
          [L.labels.totalBudget, totalBudget],
          [L.labels.amountRequested, amountRequested],
          [L.labels.q1, q1],
          [L.labels.q2, q2],
          [L.labels.q3, q3],
          [L.labels.q4, q4 || w.notProvided],
        ] },
        { heading: L.requiredDocumentsHeading, rows: [
          [L.labels.projectBudget, budgetResult.ok ? fileLine(lang, budgetFile.name, isAttached(budgetFile.name), budgetResult.pathname) : budgetFile.name],
        ] },
        { heading: L.additionalInfoHeading, rows: [
          [L.labels.referral, optList([referral], lang, FUND_REFERRAL_LABELS_FR, referralOther)],
        ] },
      ])

      const resend = getResendClient()

      const { error: adminError } = await resend.emails.send({
        from: getFromAddress(),
        to: getProgramsEmail(),
        replyTo: contactEmail,
        subject: `${fr ? 'Candidature au Fonds Mbal Lekeaka' : 'Mbal Lekeaka Fund Application'} — ${orgName}`,
        attachments,
        text,
        html,
      })
      if (adminError) console.error('Mbal Lekeaka application notification email error')

      // Confirmation email to the applicant
      try {
        const cfSubject = fr
          ? 'Proposition re\u00e7ue\u00a0: Fonds Mbal Lekeaka'
          : 'Proposal received: Mbal Lekeaka Fund'
        const cfBody = fr
          ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(contactFirstName)},</p>
             <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis une proposition au Fonds Mbal Lekeaka au nom ${frDe(escapeHtml(orgName))}. Votre dossier nous est bien parvenu.</p>
             <p style="margin:0 0 16px;">Notre \u00e9quipe examinera votre proposition au regard des crit\u00e8res de s\u00e9lection du fonds et vous contactera lorsqu\u2019une d\u00e9cision aura \u00e9t\u00e9 prise.</p>
             <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Cordialement,</p>
             <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Global Impact Institution</p>`
          : `<p style="margin:0 0 16px;">Dear ${escapeHtml(contactFirstName)},</p>
             <p style="margin:0 0 16px;">Thank you for submitting a proposal to the Mbal Lekeaka Fund on behalf of ${escapeHtml(orgName)}. We have received your submission.</p>
             <p style="margin:0 0 16px;">Our team will review your proposal against the fund\u2019s selection criteria and contact you once a decision has been made.</p>
             <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
             <p style="margin:0 0 4px;">Sincerely,</p>
             <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
        await resend.emails.send({
          from: getFromAddress(), to: contactEmail, subject: cfSubject,
          html: renderBrandedEmail(cfBody, fr ? 'fr' : 'en'),
        })
      } catch (cfErr) {
        console.error('Mbal Lekeaka confirmation email failed:', cfErr instanceof Error ? cfErr.message : 'unknown')
      }
    } catch (emailErr) {
      console.error('Mbal Lekeaka application: email step failed, submission already persisted:', emailErr instanceof Error ? emailErr.message : 'unknown')
    }

    return NextResponse.json({ ok: true, referenceId: result.referenceId })
  } catch (err) {
    for (const p of uploadedPathnames) await deleteFormFile(p).catch(() => {})
    console.error('Mbal Lekeaka application API error:', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
  }
}
