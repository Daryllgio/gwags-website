/* Where an applicant could stay during a placement (their own home or that of
   family, relatives or friends). Shared by the Scholars and Foretia Fellows
   portals: client-safe, so the page and the API validate the same way.
   Every applicant lists at least one location, starting with where they live. */

export type AccommodationRow = { region?: string; city?: string }
export interface AccommodationAnswers {
  accommodations?: AccommodationRow[]
}

const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0

/** Field keys for missing values: acc_<i>_region and acc_<i>_city (0-based).
 * At least one row is required. */
export function accommodationErrors(a: AccommodationAnswers): string[] {
  const rows = a.accommodations?.length ? a.accommodations : [{}]
  const errs: string[] = []
  rows.forEach((r, i) => {
    if (!filled(r.region)) errs.push(`acc_${i}_region`)
    if (!filled(r.city)) errs.push(`acc_${i}_city`)
  })
  return errs
}

/** The field as it should be stored. */
export function accommodationSlice(a: AccommodationAnswers): Required<AccommodationAnswers> {
  return { accommodations: (a.accommodations ?? []).map(r => ({ region: r.region ?? '', city: r.city ?? '' })) }
}

/** One line per location ("Region: City"), for the review page and team emails. */
export function accommodationLines(a: AccommodationAnswers, regionLabel: (r: string) => string): string[] {
  return (a.accommodations ?? []).filter(r => filled(r.region) || filled(r.city))
    .map(r => [r.region ? regionLabel(r.region) : '', r.city?.trim() ?? ''].filter(Boolean).join(': '))
}
