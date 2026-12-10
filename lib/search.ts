/* Shared search for every searchable dropdown (country, region, phone code,
   languages, skills, sectors).

   - Matches the start of any word: "c" finds "Cameroun" and "Îles Cook", not
     "Morocco"; "dem" finds "Congo (Democratic Republic)".
   - Names that start with what was typed come first, then names where a
     later word does; otherwise the list keeps its own order.
   - Accents and capitals are ignored: "cote" finds "Côte d'Ivoire",
     "etats" finds "États-Unis". */

/** Lowercase, accents removed, punctuation and spaces collapsed to single spaces. */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Options whose label matches the query, best matches first. */
export function searchOptions(options: string[], query: string, labelOf: (o: string) => string): string[] {
  const q = normalizeForSearch(query)
  if (!q) return options
  const starts: string[] = []
  const wordStarts: string[] = []
  for (const o of options) {
    const label = normalizeForSearch(labelOf(o))
    if (label.startsWith(q)) starts.push(o)
    else if ((' ' + label).includes(' ' + q)) wordStarts.push(o)
  }
  return [...starts, ...wordStarts]
}
