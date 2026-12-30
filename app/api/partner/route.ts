import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml, frDe } from '@/lib/mail'
import { t } from '@/lib/translations'
import { regionLabel } from '@/lib/regionLabels'
import { buildNotification, optLabel, optList, notifyWords, asLang } from '@/lib/notificationEmail'
import { COUNTRY_LABELS_FR, SECTOR_LABELS_FR } from '@/lib/countries'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { getContactEmail } from '@/lib/emailRouting'
import { createSubmission, findSubmissionByIdempotencyKey, SocialLinkInput } from '@/lib/db/submissions'
import { partnershipSubmissions } from '@/lib/db/schema'

export async function POST(req: NextRequest) {
  try {
    if (isRateLimited(getClientIp(req))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
    }

    const body = await req.json()

    // Honeypot — bots that fill this hidden field get a fake success.
    if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
      return NextResponse.json({ ok: true })
    }

    const idempotencyKey = cleanText(body.idempotencyKey, 200)
    if (!idempotencyKey) {
      return NextResponse.json({ error: 'Missing idempotency key' }, { status: 400 })
    }

    const contactFirstName = cleanText(body.contactFirstName, 100)
    const contactLastName = cleanText(body.contactLastName, 100)
    const contactRole = cleanText(body.contactRole, 150)
    const contactEmail = cleanText(body.contactEmail, 200)
    const contactPhone = cleanText(body.contactPhone, 40)
    const orgName = cleanText(body.orgName, 150)
    const orgEmail = cleanText(body.orgEmail, 200)
    const orgPhone = cleanText(body.orgPhone, 40)
    const website = cleanText(body.website, 200)
    const country = cleanText(body.country, 100)
    const region = cleanText(body.region, 150)
    const city = cleanText(body.city, 100)
    const sectorOther = cleanText(body.sectorOther, 150)
    const orgDesc = cleanText(body.orgDesc, 300)
    const message = cleanText(body.message, 1000)

    const sectors: string[] = Array.isArray(body.sectors) ? body.sectors.filter((s: unknown) => typeof s === 'string') : []
    const socialMedia: SocialLinkInput[] = Array.isArray(body.socialMedia)
      ? body.socialMedia
        .filter((r: unknown): r is { platform: string; url: string } =>
          typeof r === 'object' && r !== null &&
          typeof (r as Record<string, unknown>).platform === 'string' &&
          typeof (r as Record<string, unknown>).url === 'string')
        .slice(0, 4)
      : []

    if (!contactFirstName || !contactLastName || !contactRole || !contactEmail || !contactPhone || !orgName || !orgEmail || !country || !region || !city || sectors.length === 0 || !orgDesc || !message) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!isValidEmail(orgEmail) || !isValidEmail(contactEmail)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }

    const existing = await findSubmissionByIdempotencyKey(idempotencyKey)
    if (existing) {
      return NextResponse.json({ ok: true, referenceId: existing.referenceId })
    }

    let result
    try {
      result = await createSubmission({
        formType: 'partnership_submission',
        idempotencyKey,
        applicantName: `${contactFirstName} ${contactLastName}`,
        applicantEmail: contactEmail,
        socialLinks: socialMedia,
        insertFormRow: async (tx, submissionId) => {
          await tx.insert(partnershipSubmissions).values({
            submissionId,
            contactFirstName, contactLastName, contactRole, contactEmail, contactPhone,
            orgName, orgEmail,
            orgPhone: orgPhone || null,
            website: website || null,
            country, region, city,
            sectors,
            sectorOther: sectors.includes('Other') ? (sectorOther || null) : null,
            orgDesc, message,
          })
        },
      })
    } catch (dbErr) {
      console.error('Partner DB persistence error:', dbErr instanceof Error ? dbErr.message : 'unknown')
      return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
    }

    if (!result) {
      const raced = await findSubmissionByIdempotencyKey(idempotencyKey)
      return NextResponse.json({ ok: true, referenceId: raced?.referenceId })
    }

    // From here on, the submission is durably persisted. Email failures are
    // notification-only problems — log them, never undo the submission.
    try {
      // Written in the language the form was filled in, with the form's
      // labels, sections and option wording, in the form's order.
      const lang = asLang(body.lang)
      const L = t[lang].partnerPage
      const fr = lang === 'fr'
      const none = notifyWords(lang).notProvided
      const { text, html } = buildNotification(lang, fr ? 'Demande de partenariat' : 'Partnership Inquiry', [
        { heading: L.contactSectionHeading, rows: [
          [L.labels.contactFirstName, contactFirstName],
          [L.labels.contactLastName, contactLastName],
          [L.labels.contactRole, contactRole],
          [L.labels.contactPhone, contactPhone],
          [L.labels.contactEmail, contactEmail],
        ] },
        { heading: L.orgSectionHeading, rows: [
          [L.labels.orgName, orgName],
          [L.labels.orgEmail, orgEmail],
          [L.labels.orgPhone, orgPhone || none],
          [L.labels.country, optLabel(country, lang, COUNTRY_LABELS_FR)],
          [L.labels.region, regionLabel(country, region, lang)],
          [L.labels.city, city],
          [L.labels.sector, optList(sectors, lang, SECTOR_LABELS_FR, sectorOther)],
          [L.labels.website, website || none],
          [L.labels.socialMedia, socialMedia.length > 0 ? socialMedia.map(r => `${r.platform}: ${r.url}`).join('\n') : none],
          [L.labels.orgDesc, orgDesc],
        ] },
        { heading: L.interestSectionHeading, rows: [
          [L.labels.message, message],
        ] },
      ])

      const resend = getResendClient()
      const { error } = await resend.emails.send({
        from: getFromAddress(),
        to: getContactEmail(),
        replyTo: contactEmail,
        subject: `${fr ? 'Demande de partenariat' : 'Partnership Inquiry'} — ${orgName}`,
        text,
        html,
      })
      if (error) console.error('Partner notification email error:', error)
    } catch (emailErr) {
      console.error('Partner: email step failed, submission already persisted:', emailErr instanceof Error ? emailErr.message : 'unknown')
    }

    // Confirmation to the contact person
    try {
      const lang = asLang(body.lang)
      const fr = lang === 'fr'
      const cfBody = fr
        ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(contactFirstName)},</p>
           <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis une demande de partenariat au nom ${frDe(escapeHtml(orgName))}. Nous avons bien re\u00e7u votre demande.</p>
           <p style="margin:0 0 16px;">Notre \u00e9quipe examinera votre demande et vous contactera lorsqu\u2019une d\u00e9cision aura \u00e9t\u00e9 prise.</p>
           <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:contact@gwags.org" style="color:#0A1128;">contact@gwags.org</a>.</p>
           <p style="margin:0 0 4px;">Cordialement,</p>
           <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Global Impact Institution</p>`
        : `<p style="margin:0 0 16px;">Dear ${escapeHtml(contactFirstName)},</p>
           <p style="margin:0 0 16px;">Thank you for submitting a partnership inquiry on behalf of ${escapeHtml(orgName)}. We have received your inquiry.</p>
           <p style="margin:0 0 16px;">Our team will review your inquiry and contact you once a decision has been made.</p>
           <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:contact@gwags.org" style="color:#0A1128;">contact@gwags.org</a>.</p>
           <p style="margin:0 0 4px;">Sincerely,</p>
           <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
      await getResendClient().emails.send({
        from: getFromAddress(),
        to: contactEmail,
        subject: fr ? `Demande de partenariat re\u00e7ue\u00a0: ${orgName}` : `Partnership inquiry received: ${orgName}`,
        html: renderBrandedEmail(cfBody, lang),
      })
    } catch (cfErr) {
      console.error('Partner confirmation email failed:', cfErr instanceof Error ? cfErr.message : 'unknown')
    }

    return NextResponse.json({ ok: true, referenceId: result.referenceId })
  } catch (err) {
    console.error('Partner API error:', err)
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500 })
  }
}
