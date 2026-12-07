import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { t, type Lang } from '@/lib/translations'
import { getStripe } from '@/lib/stripe'
import { MIN_DONATION_USD, parseDonationCurrency, formatDonationAmount } from '@/lib/donation'

const stripe = getStripe()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const resolveLang = (lang: unknown): Lang => (lang === 'fr' ? 'fr' : 'en')

export async function POST(req: NextRequest) {
  let d = t.en.donationOverlay
  try {
    const { amount, name, email, lang, currency: rawCurrency } = await req.json()
    d = t[resolveLang(lang)].donationOverlay

    const currency = parseDonationCurrency(rawCurrency)
    if (!currency) {
      return NextResponse.json({ error: d.invalidCurrencyError }, { status: 400 })
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < MIN_DONATION_USD) {
      const min = formatDonationAmount(MIN_DONATION_USD, currency, resolveLang(lang), false)
      return NextResponse.json({ error: d.amountTooLowError.replace('{amount}', min) }, { status: 400 })
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
      return NextResponse.json({ error: d.manageEmailInvalid }, { status: 400 })
    }

    const customer = await stripe.customers.create({
      name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
      email: email.trim(),
      // Stamp language so the invoice.payment_succeeded webhook localizes the
      // initial + renewal confirmation emails.
      metadata: { lang: resolveLang(lang) },
    })

    // No fixed pricing catalog for recurring donations — create a Price on the
    // fly that matches the donor's exact custom monthly amount.
    const price = await stripe.prices.create({
      currency,
      unit_amount: Math.round(amount * 100),
      recurring: { interval: 'month' },
      product_data: { name: 'Gwags Monthly Donation' },
    })

    const subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: price.id }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      // Persist the donor's language so the invoice.payment_succeeded webhook
      // can localize the (initial + renewal) confirmation emails.
      metadata: { lang: resolveLang(lang) },
      expand: ['latest_invoice.confirmation_secret'],
    })

    // Current Stripe API versions expose the invoice's PaymentIntent client
    // secret via `confirmation_secret` rather than a nested `payment_intent`.
    const invoice = subscription.latest_invoice as Stripe.Invoice & {
      confirmation_secret?: { client_secret: string | null }
    }
    const clientSecret = invoice?.confirmation_secret?.client_secret ?? null

    if (!clientSecret) {
      return NextResponse.json({ error: d.paymentStartError }, { status: 500 })
    }

    return NextResponse.json({ clientSecret, customerId: customer.id, subscriptionId: subscription.id })
  } catch (err) {
    console.error('create-subscription error:', err)
    const message = err instanceof Stripe.errors.StripeError ? err.message : d.paymentStartError
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
