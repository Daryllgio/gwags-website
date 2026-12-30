import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { getResendClient, getFromEmail, renderBrandedEmail } from '@/lib/mail'
import { buildNotification } from '@/lib/notificationEmail'
import { claimEventOnce } from '@/lib/idempotency'
import { getDonationsEmail } from '@/lib/emailRouting'
import { getStripe } from '@/lib/stripe'
import { ONE_TIME_DONATION_DESCRIPTION } from '@/lib/donation'

export const runtime = 'nodejs'

function requireEnv(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const stripe = getStripe()
const webhookSecret = requireEnv(process.env.STRIPE_WEBHOOK_SECRET, 'STRIPE_WEBHOOK_SECRET')

const NAVY = '#0A1128'
const GOLD = '#D4AF37'

/* Description set by /api/create-payment-intent for standalone one-time
   donations. Subscription invoices also fire payment_intent.succeeded, but
   Stripe generates those PaymentIntents internally and never sets this exact
   description — checking it reliably excludes monthly renewal charges from the
   one-time donor/internal emails below. Shared constant so this and the
   reminder cron's eligibility check stay in lockstep. */
const ONE_TIME_DESCRIPTION = ONE_TIME_DONATION_DESCRIPTION

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}


/* Currency-aware money formatter (invoice amounts carry their own currency). */
const formatMoney = (cents: number, currency: string, lang: 'en' | 'fr' = 'en') =>
  new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)

/* ONE Gwags-branded thank-you email per successful monthly payment — used for
   both the initial payment and every renewal. The donated amount is woven into
   the prose (no separate receipt email, no invoice-style line-item breakdown),
   per the intended donor experience. Bilingual via the donor's stored `lang`.
   Deliberately NOT a tax receipt. */
function monthlyPaymentEmail(
  lang: 'en' | 'fr',
  o: { amount: string; isInitial: boolean; portalUrl: string | null; name: string },
): { subject: string; html: string } {
  const fr = lang === 'fr'
  const manage = o.portalUrl
  const subject = fr
    ? (o.isInitial ? 'Don mensuel re\u00e7u\u00a0: Merci pour votre soutien' : 'Don mensuel re\u00e7u\u00a0: Merci pour votre soutien continu')
    : (o.isInitial ? 'Monthly donation received: Thank you for your support' : 'Monthly donation received: Thank you for your continued support')
  const body = fr
    ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">${o.isInitial
         ? `Nous vous remercions d\u2019\u00eatre devenu donateur mensuel de Gwags Global Impact Institution. Votre premier don de <strong>${o.amount}</strong> a bien \u00e9t\u00e9 re\u00e7u.`
         : `Nous vous remercions pour votre soutien continu. Votre don mensuel de <strong>${o.amount}</strong> a bien \u00e9t\u00e9 re\u00e7u.`}</p>
       <p style="margin:0 0 16px;">Votre g\u00e9n\u00e9rosit\u00e9 nous permet de planifier sur le long terme et de p\u00e9renniser nos programmes ainsi que notre r\u00e9seau.</p>
       ${manage ? `<p style="margin:0 0 16px;">Vous pouvez mettre \u00e0 jour votre moyen de paiement ou g\u00e9rer votre don \u00e0 tout moment via le lien ci-dessous.</p>
       <p style="margin:0 0 16px;"><a href="${manage}" style="color:#1a6dba; font-weight:600;">G\u00e9rer mon don mensuel</a></p>` : ''}
       <p style="margin:0 0 16px;">Pour toute question concernant votre don, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0;"><strong>D\u00e9partement du d\u00e9veloppement</strong><br>Gwags Global Impact Institution</p>`
    : `<p style="margin:0 0 16px;">Dear ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">${o.isInitial
         ? `Thank you for becoming a monthly donor with Gwags Global Impact Institution. Your first donation of <strong>${o.amount}</strong> has been received.`
         : `Thank you for your continued support. Your monthly donation of <strong>${o.amount}</strong> has been received.`}</p>
       <p style="margin:0 0 16px;">Your generosity gives us the stability to plan ahead and sustain our programs and network.</p>
       ${manage ? `<p style="margin:0 0 16px;">You can update your payment method or manage your donation at any time using the link below.</p>
       <p style="margin:0 0 16px;"><a href="${manage}" style="color:#1a6dba; font-weight:600;">Manage monthly donation</a></p>` : ''}
       <p style="margin:0 0 16px;">If you have any questions about your donation, please contact us at <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0;"><strong>Development Department</strong><br>Gwags Global Impact Institution</p>`
  return { subject, html: renderBrandedEmail(body, lang) }
}

/* Bilingual one-time-donation receipt, matching the institutional confirmation
   email format used across all other Gwags forms. */
function oneTimeThankYouEmail(lang: 'en' | 'fr', o: { name: string; amount: string }): { subject: string; html: string } {
  const fr = lang === 'fr'
  const subject = fr
    ? 'Don re\u00e7u\u00a0: Merci pour votre soutien'
    : 'Donation received: Thank you for your support'
  const body = fr
    ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">Nous vous remercions pour votre g\u00e9n\u00e9reux don de <strong>${o.amount}</strong> \u00e0 Gwags Global Impact Institution. Votre contribution nous est bien parvenue.</p>
       <p style="margin:0 0 16px;">Votre soutien finance directement nos programmes ainsi que les organisations de notre r\u00e9seau.</p>
       <p style="margin:0 0 16px;">Pour toute question concernant votre don, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0;"><strong>D\u00e9partement du d\u00e9veloppement</strong><br>Gwags Global Impact Institution</p>`
    : `<p style="margin:0 0 16px;">Dear ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">Thank you for your generous donation of <strong>${o.amount}</strong> to Gwags Global Impact Institution. We have received your contribution.</p>
       <p style="margin:0 0 16px;">Your support directly funds our programs and the organizations in our network.</p>
       <p style="margin:0 0 16px;">If you have any questions about your donation, please contact us at <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0;"><strong>Development Department</strong><br>Gwags Global Impact Institution</p>`
  return { subject, html: renderBrandedEmail(body, lang) }
}

/* Bilingual failed-monthly-payment notice. Donor language comes from the
   Customer via retrieveCustomerSafe, same as handleInvoicePaymentSucceeded. */
function paymentFailedEmail(lang: 'en' | 'fr', o: { name: string; portalUrl: string | null }): { subject: string; html: string } {
  const fr = lang === 'fr'
  const manage = o.portalUrl
  const subject = fr
    ? 'Action requise\u00a0: votre don mensuel n\u2019a pas pu \u00eatre trait\u00e9'
    : 'Action needed: your monthly donation could not be processed'
  const body = fr
    ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">Votre don mensuel \u00e0 Gwags Global Impact Institution n\u2019a pas pu \u00eatre trait\u00e9.</p>
       <p style="margin:0 0 16px;">Cela survient g\u00e9n\u00e9ralement apr\u00e8s l\u2019expiration d\u2019une carte bancaire ou un changement de coordonn\u00e9es de facturation. Veuillez mettre \u00e0 jour votre moyen de paiement via le lien ci-dessous pour maintenir votre don mensuel actif.</p>
       ${manage ? `<p style="margin:0 0 16px;"><a href="${manage}" style="color:#1a6dba; font-weight:600;">Mettre \u00e0 jour vos informations de paiement</a></p>` : ''}
       <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0;"><strong>D\u00e9partement du d\u00e9veloppement</strong><br>Gwags Global Impact Institution</p>`
    : `<p style="margin:0 0 16px;">Dear ${escapeHtml(o.name)},</p>
       <p style="margin:0 0 16px;">Your monthly donation to Gwags Global Impact Institution could not be processed.</p>
       <p style="margin:0 0 16px;">This typically happens after a card expires or billing details change. Please update your payment details using the link below to keep your monthly donation active.</p>
       ${manage ? `<p style="margin:0 0 16px;"><a href="${manage}" style="color:#1a6dba; font-weight:600;">Update your payment details</a></p>` : ''}
       <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0;"><strong>Development Department</strong><br>Gwags Global Impact Institution</p>`
  return { subject, html: renderBrandedEmail(body, lang) }
}

/* Simple, readable HTML shell matching the site's navy/gold palette —
   not a marketing template, just a clean wrapper around the message body. */
function emailShell(bodyHtml: string, lang: 'en' | 'fr'): string {
  return `
<div lang="${lang}" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: ${NAVY};">
  <div style="margin-bottom: 24px;">
    <span style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${GOLD}; letter-spacing: 0.05em;">Gwags</span>
    <div style="font-size: 11px; letter-spacing: 0.15em; color: ${GOLD}; text-transform: uppercase; margin-top: 2px;">Global Impact Institution</div>
  </div>
  <div style="font-size: 15px; line-height: 1.7;">
    ${bodyHtml}
  </div>
</div>
  `.trim()
}

/* Donor-facing emails (one-time confirmation, monthly payment confirmation,
   payment-failed notice, end of monthly donation). Set to false to switch them
   off; notifications to the Gwags donations inbox go out either way. */
const DONOR_EMAILS_ENABLED = true

const donorFromName = (lang: 'en' | 'fr') => (lang === 'fr' ? 'Gwags Global Impact Institution' : 'Gwags Global Impact Institution')

async function sendMail(to: string, subject: string, bodyHtml: string, fromName: string, lang?: 'en' | 'fr') {
  const resend = getResendClient()
  const { error } = await resend.emails.send({
    from: `"${fromName}" <${getFromEmail()}>`,
    to,
    subject,
    html: lang ? emailShell(bodyHtml, lang) : bodyHtml,
  })
  if (error) throw new Error(error.message)
}

/* Subscription events only carry a customer ID, not the customer's email/name,
   so this looks them up. Never throws — if the lookup fails (in practice this
   should be rare, since Stripe only sends events for customers that genuinely
   exist), the internal notification email should still go out rather than the
   whole handler aborting silently. */
async function retrieveCustomerSafe(customerId: string): Promise<{ email: string | null; name: string; lang: 'en' | 'fr' }> {
  try {
    const customer = await stripe.customers.retrieve(customerId)
    if (customer.deleted) return { email: null, name: 'Anonymous donor', lang: 'en' }
    return {
      email: customer.email,
      name: customer.name || 'Anonymous donor',
      // Donor language is stamped onto the Customer at donation time (see
      // create-subscription / upgrade-to-monthly) so renewal emails localize.
      lang: customer.metadata?.lang === 'fr' ? 'fr' : 'en',
    }
  } catch (err) {
    console.error('webhook: failed to retrieve customer:', err)
    return { email: null, name: 'Anonymous donor', lang: 'en' }
  }
}

/* Builds a Billing Portal link for the donor-facing "manage your donation"
   emails — same call as /api/create-portal-session. Returns null on failure
   (e.g. the Customer Portal hasn't been configured in the Stripe Dashboard
   yet) so the surrounding email can still send without that link. */
async function getPortalUrl(customerId: string): Promise<string | null> {
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${process.env.SITE_URL || 'http://localhost:3000'}/get-involved?portal=return`,
    })
    return session.url
  } catch (err) {
    console.error('webhook: failed to create billing portal session:', err)
    return null
  }
}

async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent) {
  if (paymentIntent.description !== ONE_TIME_DESCRIPTION) return

  // Donor email comes from the Customer (create-payment-intent always creates
  // one with the donor's email) rather than `receipt_email`, so we don't rely
  // on a field whose only other effect is triggering a duplicate Stripe receipt.
  const customerId = typeof paymentIntent.customer === 'string' ? paymentIntent.customer : paymentIntent.customer?.id
  const cust = customerId ? await retrieveCustomerSafe(customerId) : { email: null as string | null, name: 'Anonymous donor', lang: 'en' as const }
  const email = cust.email
  const name = paymentIntent.metadata?.donor_name || cust.name || 'Anonymous donor'
  const amount = formatMoney(paymentIntent.amount, paymentIntent.currency, cust.lang)

  if (DONOR_EMAILS_ENABLED && email) {
    const { subject, html } = oneTimeThankYouEmail(cust.lang, { name, amount })
    await sendMail(email, subject, html, donorFromName(cust.lang))
      .catch(err => console.error('webhook: failed to send donor thank-you email:', err))
  }

  const internalEmail = getDonationsEmail()
  if (internalEmail) {
    await sendMail(
      internalEmail,
      `New one-time donation received — ${amount}`,
      buildNotification('en', 'One-time donation', [{ rows: [['Name', name], ['Email', email || 'Not provided'], ['Amount', amount]] }]).html,
      'Gwags Website',
    ).catch(err => console.error('webhook: failed to send internal notification email:', err))
  }
}

/* Fires for both the initial subscription payment (billing_reason
   'subscription_create') and each successful renewal ('subscription_cycle').
   This is the single source of truth for "a monthly donation payment
   succeeded", so the donor gets exactly ONE combined confirmation+thank-you
   email per successful monthly charge. It intentionally replaces the old
   customer.subscription.created email, which fired on subscription creation
   BEFORE the first payment was confirmed (the subscription is created
   `default_incomplete`). The internal "new subscription" notification fires
   only on the initial payment, now gated on real payment success. */
async function handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
  const billingReason = invoice.billing_reason
  if (billingReason !== 'subscription_create' && billingReason !== 'subscription_cycle') return
  const isInitial = billingReason === 'subscription_create'

  const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id

  const cust = customerId ? await retrieveCustomerSafe(customerId) : { email: null as string | null, name: 'Anonymous donor', lang: 'en' as const }
  const lang = cust.lang
  const email = invoice.customer_email || cust.email
  const name = invoice.customer_name || cust.name
  const amount = formatMoney(invoice.amount_paid, invoice.currency, lang)
  const portalUrl = DONOR_EMAILS_ENABLED && customerId ? await getPortalUrl(customerId) : null

  if (DONOR_EMAILS_ENABLED && email) {
    const { subject, html } = monthlyPaymentEmail(lang, { amount, isInitial, portalUrl, name })
    await sendMail(email, subject, html, donorFromName(lang))
      .catch(err => console.error('webhook: failed to send monthly payment confirmation email:', err))
  }

  // Internal notification on the START of a monthly donation only (not every
  // renewal), preserving the prior "new subscription" alert but now gated on a
  // genuinely successful first payment.
  if (isInitial) {
    const internalEmail = getDonationsEmail()
    if (internalEmail) {
      await sendMail(
        internalEmail,
        `New monthly donation started — ${amount} / month`,
        buildNotification('en', 'New monthly donation', [{ rows: [['Name', name], ['Email', email || 'Not provided'], ['Monthly amount', amount]] }]).html,
        'Gwags Website',
      ).catch(err => console.error('webhook: failed to send internal notification email:', err))
    }
  }
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
  const { email, name, lang } = await retrieveCustomerSafe(customerId)
  const fr = lang === 'fr'
  const price = subscription.items.data[0]?.price
  const amount = formatMoney(price?.unit_amount ?? 0, price?.currency ?? subscription.currency, lang)
  const siteUrl = process.env.SITE_URL || 'https://gwags.org'
  const donateLink = `${siteUrl}${fr ? '/fr' : ''}/get-involved?action=donate&frequency=monthly`

  if (DONOR_EMAILS_ENABLED && email) {
    try {
      const cfBody = fr
        ? `<p style="margin:0 0 16px;">Cher / Ch\u00e8re ${escapeHtml(name)},</p>
           <p style="margin:0 0 16px;">Nous confirmons l\u2019arr\u00eat de votre don mensuel \u00e0 Gwags Global Impact Institution. Aucun autre pr\u00e9l\u00e8vement ne sera effectu\u00e9 sur votre moyen de paiement.</p>
           <p style="margin:0 0 16px;">Si cet arr\u00eat est une erreur ou si vous souhaitez reprendre votre don mensuel, vous pouvez le faire via le lien ci-dessous.</p>
           <p style="margin:0 0 16px;"><a href="${donateLink}" style="color:#1a6dba; font-weight:600;">Faire un don mensuel</a></p>
           <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
           <p style="margin:0 0 4px;">Cordialement,</p>
           <p style="margin:0;"><strong>D\u00e9partement du d\u00e9veloppement</strong><br>Gwags Global Impact Institution</p>`
        : `<p style="margin:0 0 16px;">Dear ${escapeHtml(name)},</p>
           <p style="margin:0 0 16px;">Your monthly donation to Gwags Global Impact Institution has ended. No further charges will be made to your payment method.</p>
           <p style="margin:0 0 16px;">If this was a mistake or you wish to resume your support, you can start a new monthly donation using the link below.</p>
           <p style="margin:0 0 16px;"><a href="${donateLink}" style="color:#1a6dba; font-weight:600;">Start a monthly donation</a></p>
           <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:donate@gwags.org" style="color:#0A1128;">donate@gwags.org</a>.</p>
           <p style="margin:0 0 4px;">Sincerely,</p>
           <p style="margin:0;"><strong>Development Department</strong><br>Gwags Global Impact Institution</p>`
      await getResendClient().emails.send({
        from: `"${donorFromName(lang)}" <${getFromEmail()}>`,
        to: email,
        subject: fr ? 'Fin de votre don mensuel' : 'Your monthly donation has ended',
        html: renderBrandedEmail(cfBody, lang),
      })
    } catch (err) {
      console.error('webhook: failed to send cancellation email:', err instanceof Error ? err.message : 'unknown')
    }
  }

  const internalEmail = getDonationsEmail()
  if (internalEmail) {
    await sendMail(
      internalEmail,
      `Monthly subscription canceled — ${amount} / month`,
      buildNotification('en', 'Monthly subscription canceled', [{ rows: [['Name', name], ['Email', email || 'Not provided'], ['Monthly amount', amount]] }]).html,
      'Gwags Website',
    ).catch(err => console.error('webhook: failed to send internal notification email:', err))
  }
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
  const cust = customerId ? await retrieveCustomerSafe(customerId) : { email: null as string | null, name: 'Anonymous donor', lang: 'en' as const }
  const email = invoice.customer_email || cust.email
  const name = invoice.customer_name || cust.name
  const amount = formatMoney(invoice.amount_due, invoice.currency)

  // Current Stripe API versions don't expose a single flat failure-reason
  // field directly on the Invoice object the way older versions did via
  // Invoice.payment_intent.last_payment_error. This reads the closest
  // available field defensively; verify the exact shape against a real
  // failed-payment event once the webhook is live and adjust if needed.
  const failureReason =
    (invoice as unknown as { last_finalization_error?: { message?: string } }).last_finalization_error?.message
    || 'No specific failure reason was provided by Stripe.'

  const portalUrl = DONOR_EMAILS_ENABLED && customerId ? await getPortalUrl(customerId) : null

  if (DONOR_EMAILS_ENABLED && email) {
    const { subject, html } = paymentFailedEmail(cust.lang, { name, portalUrl })
    await sendMail(email, subject, html, donorFromName(cust.lang))
      .catch(err => console.error('webhook: failed to send payment-failed email:', err))
  }

  const internalEmail = getDonationsEmail()
  if (internalEmail) {
    await sendMail(
      internalEmail,
      `Monthly donation payment failed — ${amount}`,
      buildNotification('en', 'Payment failed', [{ rows: [['Name', name], ['Email', email || 'Not provided'], ['Amount', amount], ['Failure reason', failureReason]] }]).html,
      'Gwags Website',
    ).catch(err => console.error('webhook: failed to send internal notification email:', err))
  }
}

export async function POST(req: NextRequest) {
  // Signature verification requires the raw, unparsed request body.
  const rawBody = await req.text()
  const signature = req.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing Stripe signature.' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    console.error('webhook: signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 })
  }

  // Claim this event ID before doing any work, so two concurrent deliveries
  // of the same event can't both process it (see lib/idempotency.ts for the
  // atomic mechanism, its current status, and why unconfigured = process
  // normally rather than fail-closed). Handler behavior below this point is
  // unchanged — this only decides whether they run at all.
  const shouldProcess = await claimEventOnce(event.id)
  if (!shouldProcess) {
    console.log(`webhook: duplicate delivery of ${event.type} (${event.id}) — already processed, skipping.`)
    return NextResponse.json({ received: true, duplicate: true })
  }

  // Processing errors (including email failures) are logged but must never
  // block the 200 response below — Stripe retries on non-2xx responses, and
  // the event itself was received and verified successfully regardless of
  // whether our follow-up emails succeed.
  try {
    switch (event.type) {
      case 'payment_intent.succeeded':
        await handlePaymentIntentSucceeded(event.data.object as Stripe.PaymentIntent)
        break
      case 'invoice.payment_succeeded':
        // Initial monthly payment + every renewal — the single source of truth
        // for a successful monthly donation (see handler). Replaces the former
        // customer.subscription.created email, which fired before payment.
        await handleInvoicePaymentSucceeded(event.data.object as Stripe.Invoice)
        break
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription)
        break
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice)
        break
      default:
        // Unhandled event type — acknowledge without processing or logging.
        break
    }
  } catch (err) {
    console.error(`webhook: error while processing ${event.type}:`, err)
  }

  return NextResponse.json({ received: true })
}
