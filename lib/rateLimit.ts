import { NextRequest } from 'next/server'

const WINDOW_MS = 10 * 60 * 1000
const MAX_REQUESTS = 5

// Best-effort, in-memory only: resets on cold start and isn't shared across
// serverless instances. Meant as a cheap deterrent layered on top of the
// honeypot field, not a hard guarantee.
const hits = new Map<string, number[]>()

export function getClientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) return forwardedFor.split(',')[0].trim()
  return req.headers.get('x-real-ip') || 'unknown'
}

/** `bucket` gives an endpoint its own counter and `max` its own limit, so the
 * multi-step application portals (sign-in, saves, uploads, recommender) don't
 * share the one-shot forms' 5-request budget. Callers without a bucket keep
 * the original behaviour. */
export function isRateLimited(ip: string, bucket = 'default', max = MAX_REQUESTS): boolean {
  const now = Date.now()
  const key = `${bucket}:${ip}`

  if (hits.size > 1000) {
    hits.forEach((timestamps, k) => {
      if (timestamps.every((t: number) => now - t > WINDOW_MS)) hits.delete(k)
    })
  }

  const recent = (hits.get(key) ?? []).filter(t => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(key, recent)

  return recent.length > max
}
