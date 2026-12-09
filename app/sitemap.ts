import type { MetadataRoute } from 'next'
import { localizePath } from '@/lib/i18n'
import { t } from '@/lib/translations'
import { NETWORK_ORGS } from '@/lib/network'
import { PEOPLE as LEADERSHIP_PEOPLE } from '@/lib/leadershipPeople'
import { ajongForetiaEvents } from '@/lib/ajongForetiaEvents'
import { healthOutreachEvents } from '@/lib/healthOutreachEvents'
import { mbalLekeakaFundEvents } from '@/lib/mbalLekeakaFundEvents'

// www.gwags.org is the domain that actually serves content; the bare
// apex (gwags.org) 308-redirects to it at the DNS/Vercel level, so it's
// used here as the canonical domain to avoid listing redirecting URLs.
export const BASE_URL = 'https://www.gwags.org'

// Leadership profile slugs still carrying a "placeholder-" key (unfilled roles,
// e.g. "[Name Placeholder]") are excluded — they aren't real, publishable pages.
const leadershipSlugs = Object.keys(LEADERSHIP_PEOPLE).filter((slug) => !slug.startsWith('placeholder-'))

// Network org detail pages are excluded while their data is still placeholder
// content (see lib/network.ts) — they'll be picked up automatically once real
// organizations replace the "Placeholder ..." entries.
const networkSlugs = NETWORK_ORGS.filter((org) => !org.name.en.startsWith('Placeholder ')).map((org) => org.slug)

const scholarsBatches = Object.keys(t.en.scholarsBatches)
const ajongForetiaSlugs = Object.keys(ajongForetiaEvents)
const healthOutreachSlugs = Object.keys(healthOutreachEvents)
const mbalLekeakaFundSlugs = Object.keys(mbalLekeakaFundEvents)

// lastModified is intentionally omitted. Nearly every page's content is
// sourced from a handful of shared files (lib/translations.ts alone backs
// 10+ unrelated pages, and the same is true of lib/leadershipPeople.ts,
// lib/network.ts, and the initiative event data files), so a file's git
// history reflects edits to OTHER pages just as often as the page in
// question — it isn't a genuine per-page signal. None of the content
// objects carry their own updatedAt/modified field either. Per Google's
// guidance, a fabricated timestamp (e.g. build time) is worse than no
// lastModified at all, so it's left out until real per-page dates exist.
export default function sitemap(): MetadataRoute.Sitemap {
  const entry = (
    path: string,
    priority: number,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']
  ): MetadataRoute.Sitemap[number] => ({
    url: `${BASE_URL}${path}`,
    changeFrequency,
    priority,
  })

  const pages: MetadataRoute.Sitemap = [
    entry('/', 1, 'weekly'),

    // Top-level static pages
    entry('/about/how-we-work', 0.8, 'monthly'),
    entry('/about/our-role', 0.8, 'monthly'),
    entry('/about/our-story', 0.8, 'monthly'),
    entry('/about/leadership', 0.8, 'monthly'),
    entry('/get-involved', 0.8, 'monthly'),
    entry('/contact', 0.7, 'monthly'),
    entry('/partner', 0.7, 'monthly'),
    entry('/network', 0.7, 'monthly'),
    entry('/initiatives/scholars', 0.8, 'monthly'),
    entry('/initiatives/ajong-foretia', 0.8, 'monthly'),
    entry('/initiatives/health-outreach', 0.8, 'monthly'),
    entry('/initiatives/mbal-lekeaka-fund', 0.8, 'monthly'),

    // Legal pages
    entry('/privacy', 0.3, 'yearly'),
    entry('/terms', 0.3, 'yearly'),

    // Leadership profiles
    ...leadershipSlugs.map((slug) => entry(`/about/leadership/${slug}`, 0.6, 'monthly')),

    // Network member organizations
    ...networkSlugs.map((slug) => entry(`/network/${slug}`, 0.5, 'monthly')),

    // Scholars cohort batches
    ...scholarsBatches.map((batch) => entry(`/initiatives/scholars/${batch}`, 0.6, 'yearly')),

    // Past-event initiative detail pages (historical record, rarely changes)
    ...ajongForetiaSlugs.map((slug) => entry(`/initiatives/ajong-foretia/${slug}`, 0.5, 'yearly')),
    ...healthOutreachSlugs.map((slug) => entry(`/initiatives/health-outreach/${slug}`, 0.5, 'yearly')),
    ...mbalLekeakaFundSlugs.map((slug) => entry(`/initiatives/mbal-lekeaka-fund/${slug}`, 0.5, 'yearly')),
  ]

  // Every page exists in English (unprefixed) and French (/fr). Both are
  // listed, each declaring the other as its alternate language version, so
  // search engines index the French pages and show each reader the right one.
  return pages.flatMap((page) => {
    const path = page.url.slice(BASE_URL.length) || '/'
    const en = `${BASE_URL}${localizePath(path, 'en')}`
    const fr = `${BASE_URL}${localizePath(path, 'fr')}`
    const alternates = { languages: { en, fr, 'x-default': en } }
    return [
      { ...page, url: en, alternates },
      { ...page, url: fr, alternates },
    ]
  })
}
