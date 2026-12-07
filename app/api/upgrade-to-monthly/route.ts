import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { t, type Lang } from '@/lib/translations'
import { getStripe } from '@/lib/stripe'
import { MIN_DONATION_USD, parseDonationCurrency, formatDonationAmount } from '@/lib/donation'

const stripe = getStripe()

const resolveLang = (lang: unknown): Lang => (lang === 'fr' ? 'fr' : 'en')

/* Converts a donor's just-completed one-time gift into a recurring monthly
   subscription, reusing the Customer + PaymentMethod already saved by
   create-payment-intent's `setup_future_usage`, so the donor isn't asked to
   re-enter their card. */
export async function POST(req: NextRequest) {
  let d = t.en.donationOverlay
  try {
    const { customerId, paymentMethodId, amount, lang, currency: rawCurrency } = await req.json()
    d = t[resolveLang(lang)].donationOverlay

    const currency = parseDonationCurrency(rawCurrency)
    if (!currency) {
      return NextResponse.json({ error: d.invalidCurrencyError }, { status: 400 })
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < MIN_DONATION_USD) {
      const min = formatDonationAmount(MIN_DONATION_USD, currency, resolveLang(lang), false)
      return NextResponse.json({ error: d.amountTooLowError.replace('{amount}', min) }, { status: 400 })
    }
    if (typeof customerId !== 'string' || !customerId || typeof paymentMethodId !== 'string' || !paymentMethodId) {
      return NextResponse.json({ error: d.paymentStartError }, { status: 400 })
    }

    // Stamp language on the existing customer so the invoice.payment_succeeded
    // webhook localizes the monthly confirmation + renewal emails.
    await stripe.customers.update(customerId, { metadata: { lang: resolveLang(lang) } }).catch(() => {})

    const price = await stripe.prices.create({
      currency,
      unit_amount: Math.round(amount * 100),
      recurring: { interval: 'month' },
      product_data: { name: 'Gwags Monthly Donation' },
    })

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: price.id }],
      default_payment_method: paymentMethodId,
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      // Persist the donor's language for the invoice.payment_succeeded emails.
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

    return NextResponse.json({ clientSecret, customerId, subscriptionId: subscription.id })
  } catch (err) {
    console.error('upgrade-to-monthly error:', err)
    const message = err instanceof Stripe.errors.StripeError ? err.message : d.paymentStartError
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
