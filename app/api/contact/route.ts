import { NextRequest, NextResponse } from 'next/server'
import { getResendClient, getFromAddress } from '@/lib/mail'
import { t } from '@/lib/translations'
import { regionLabel } from '@/lib/regionLabels'
import { buildNotification, optLabel, notifyWords, asLang } from '@/lib/notificationEmail'
import { COUNTRY_LABELS_FR } from '@/lib/countries'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { cleanText, isValidEmail } from '@/lib/validate'
import { getContactEmail } from '@/lib/emailRouting'

export async function POST(req: NextRequest) {
  try {
    if (isRateLimited(getClientIp(req))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
    }

    const body = await req.json()

    // Honeypot — bots that fill this hidden field get a fake success.
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true })
    }

    const firstName = cleanText(body.firstName, 100)
    const lastName = cleanText(body.lastName, 100)
    const email = cleanText(body.email, 200)
    const phone = cleanText(body.phone, 40)
    const country = cleanText(body.country, 100)
    const region = cleanText(body.region, 150)
    const city = cleanText(body.city, 100)
    const message = cleanText(body.message, 500)

    if (!firstName || !lastName || !email || !country || !region || !city || !message) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }

    // Written in the language the form was filled in, with the form's labels.
    const lang = asLang(body.lang)
    const L = t[lang].contactPage
    const fr = lang === 'fr'
    const { text, html } = buildNotification(lang, fr ? 'Nouveau message de contact' : 'New Contact Inquiry', null, [
      { rows: [
        [L.labels.firstName, firstName],
        [L.labels.lastName, lastName],
        [L.labels.email, email],
        [L.labels.phone, phone || notifyWords(lang).notProvided],
        [L.labels.country, optLabel(country, lang, COUNTRY_LABELS_FR)],
        [L.labels.region, regionLabel(country, region, lang)],
        [L.labels.city, city],
        [L.labels.message, message],
      ] },
    ])

    const resend = getResendClient()
    const { error } = await resend.emails.send({
      from: getFromAddress(),
      to: getContactEmail(),
      replyTo: email,
      subject: fr ? `Nouveau message de ${firstName} ${lastName}` : `New Contact Inquiry from ${firstName} ${lastName}`,
      text,
      html,
    })

    if (error) {
      console.error('Contact API Resend error:', error)
      return NextResponse.json({ error: 'Failed to send message' }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Contact API error:', err)
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 })
  }
}
