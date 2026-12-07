/* Single source of truth for donation amount rules, shared by the client
   donation overlay and every server payment route so the UI and the APIs can
   never drift to different minimums. */

/** Minimum donation amount, in whole units of the selected currency (5 USD,
   5 CAD, 5 EUR or 5 GBP), for both one-time and monthly gifts. Every preset
   amount in the overlay is already >= this. */
export const MIN_DONATION_USD = 5

/** Currencies a donor can give in. Stripe codes are lowercase. */
export const DONATION_CURRENCIES = ['usd', 'cad', 'eur', 'gbp'] as const
export type DonationCurrency = typeof DONATION_CURRENCIES[number]
export const DEFAULT_DONATION_CURRENCY: DonationCurrency = 'usd'

export const CURRENCY_INFO: Record<DonationCurrency, { code: string; symbol: string; name: { en: string; fr: string } }> = {
  usd: { code: 'USD', symbol: '$', name: { en: 'US Dollar', fr: 'Dollar américain' } },
  cad: { code: 'CAD', symbol: '$', name: { en: 'Canadian Dollar', fr: 'Dollar canadien' } },
  eur: { code: 'EUR', symbol: '€', name: { en: 'Euro', fr: 'Euro' } },
  gbp: { code: 'GBP', symbol: '£', name: { en: 'British Pound', fr: 'Livre sterling' } },
}

/** Validates a currency sent by the client. Anything unknown is rejected
   (returns null) rather than silently charged in another currency. */
export function parseDonationCurrency(value: unknown): DonationCurrency | null {
  if (value === undefined || value === null || value === '') return DEFAULT_DONATION_CURRENCY
  const v = typeof value === 'string' ? value.toLowerCase() : ''
  return (DONATION_CURRENCIES as readonly string[]).includes(v) ? (v as DonationCurrency) : null
}

/** "$25.00" in English, "25,00 $" in French. `decimals: false` drops the
   cents for whole preset amounts ("$1,000" / "1 000 $"). */
export function formatDonationAmount(amount: number, currency: DonationCurrency, lang: 'en' | 'fr', decimals = true): string {
  const { symbol } = CURRENCY_INFO[currency]
  const n = amount.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  })
  return lang === 'fr' ? `${n} ${symbol}` : `${symbol}${n}`
}

/** Same as formatDonationAmount plus the ISO code: "$25.00 CAD" / "25,00 $ CAD". */
export function formatDonationWithCode(amount: number, currency: DonationCurrency, lang: 'en' | 'fr'): string {
  return `${formatDonationAmount(amount, currency, lang)} ${CURRENCY_INFO[currency].code}`
}

/** Description set on every standalone one-time donation PaymentIntent
   (create-payment-intent). Stripe never applies it to subscription invoice
   PaymentIntents, so it's the reliable marker that distinguishes a one-time
   gift from a monthly charge. Shared here so the webhook (which filters
   notifications by it) and the reminder cron (which checks eligibility by it)
   match the exact same string. */
export const ONE_TIME_DONATION_DESCRIPTION = 'Gwags One-time Donation'

/** True when `amount` (in whole currency units) is a finite number at or above the
    minimum. Used identically on the client and in the payment APIs. */
export function isValidDonationAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isFinite(amount) && amount >= MIN_DONATION_USD
}
