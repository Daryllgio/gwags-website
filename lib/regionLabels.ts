import { getStatesForCountry } from '@/lib/locations'
import { CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'

/* French names for the Region/State dropdown. The region list comes from the
   country-state-city library, which only has English names ("Far North",
   "British Columbia") or French names with an English word added ("Estuaire
   Province", "Batha Region"). Values are always stored in the library's own
   spelling; this only changes what French readers see.

   - Countries whose names need translating get a full table below.
   - French-speaking countries get their English suffix removed
     ("Estuaire Province" → "Estuaire"). When that would make two entries
     identical (Côte d'Ivoire lists "Lacs District" and "Lacs Region"), the
     type is kept in French: "Lacs (district)", "Lacs (région)".
   - Other countries keep the library's names, which are mostly proper nouns. */

const FULL: Record<string, Record<string, string>> = {
  Cameroon: CAMEROON_REGIONS_LABELS_FR,
  Canada: {
    'British Columbia': 'Colombie-Britannique',
    'New Brunswick': 'Nouveau-Brunswick',
    'Newfoundland and Labrador': 'Terre-Neuve-et-Labrador',
    'Northwest Territories': 'Territoires du Nord-Ouest',
    'Nova Scotia': 'Nouvelle-Écosse',
    'Prince Edward Island': 'Île-du-Prince-Édouard',
    'Quebec': 'Québec',
  },
  'United States': {
    'American Samoa': 'Samoa américaines',
    'Baker Island': 'Île Baker',
    'California': 'Californie',
    'District of Columbia': 'District de Columbia',
    'Florida': 'Floride',
    'Georgia': 'Géorgie',
    'Hawaii': 'Hawaï',
    'Howland Island': 'Île Howland',
    'Jarvis Island': 'Île Jarvis',
    'Johnston Atoll': 'Atoll Johnston',
    'Kingman Reef': 'Récif Kingman',
    'Louisiana': 'Louisiane',
    'Midway Atoll': 'Atoll Midway',
    'Navassa Island': 'Île Navassa',
    'New Mexico': 'Nouveau-Mexique',
    'North Carolina': 'Caroline du Nord',
    'North Dakota': 'Dakota du Nord',
    'Northern Mariana Islands': 'Îles Mariannes du Nord',
    'Palmyra Atoll': 'Atoll Palmyra',
    'Pennsylvania': 'Pennsylvanie',
    'Puerto Rico': 'Porto Rico',
    'South Carolina': 'Caroline du Sud',
    'South Dakota': 'Dakota du Sud',
    'United States Minor Outlying Islands': 'Îles mineures éloignées des États-Unis',
    'United States Virgin Islands': 'Îles Vierges des États-Unis',
    'Virginia': 'Virginie',
    'Wake Island': 'Île Wake',
    'West Virginia': 'Virginie-Occidentale',
  },
  France: {
    'French Guiana': 'Guyane',
    'French Polynesia': 'Polynésie française',
    'French Southern and Antarctic Lands': 'Terres australes et antarctiques françaises',
    'Saint Pierre and Miquelon': 'Saint-Pierre-et-Miquelon',
    'Wallis and Futuna': 'Wallis-et-Futuna',
  },
  Belgium: {
    'Antwerp': 'Anvers',
    'Brussels-Capital Region': 'Région de Bruxelles-Capitale',
    'East Flanders': 'Flandre-Orientale',
    'Flanders': 'Flandre',
    'Flemish Brabant': 'Brabant flamand',
    'Limburg': 'Limbourg',
    'Wallonia': 'Wallonie',
    'Walloon Brabant': 'Brabant wallon',
    'West Flanders': 'Flandre-Occidentale',
  },
  Switzerland: {
    'Aargau': 'Argovie',
    'Appenzell Ausserrhoden': 'Appenzell Rhodes-Extérieures',
    'Appenzell Innerrhoden': 'Appenzell Rhodes-Intérieures',
    'Basel-Land': 'Bâle-Campagne',
    'Basel-Stadt': 'Bâle-Ville',
    'Bern': 'Berne',
    'Geneva': 'Genève',
    'Glarus': 'Glaris',
    'Graubünden': 'Grisons',
    'Nidwalden': 'Nidwald',
    'Obwalden': 'Obwald',
    'Schaffhausen': 'Schaffhouse',
    'Schwyz': 'Schwytz',
    'Solothurn': 'Soleure',
    'St. Gallen': 'Saint-Gall',
    'Thurgau': 'Thurgovie',
    'Ticino': 'Tessin',
    'Zug': 'Zoug',
    'Zürich': 'Zurich',
  },
  Rwanda: {
    'Eastern Province': "Province de l'Est",
    'Kigali district': 'Ville de Kigali',
    'Northern Province': 'Province du Nord',
    'Southern Province': 'Province du Sud',
    'Western Province': "Province de l'Ouest",
  },
  Lebanon: {
    'Akkar Governorate': 'Akkar',
    'Baalbek-Hermel Governorate': 'Baalbek-Hermel',
    'Beirut Governorate': 'Beyrouth',
    'Beqaa Governorate': 'Békaa',
    'Mount Lebanon Governorate': 'Mont-Liban',
    'Nabatieh Governorate': 'Nabatieh',
    'North Governorate': 'Liban-Nord',
    'South Governorate': 'Liban-Sud',
  },
  Algeria: { 'Algiers': 'Alger' },
  Tunisia: { 'Kef Governorate': 'Le Kef' },
  Luxembourg: {
    'Diekirch District': 'District de Diekirch',
    'Grevenmacher District': 'District de Grevenmacher',
    'Luxembourg District': 'District de Luxembourg',
  },
}

// French-speaking countries whose region names only carry an English suffix.
const STRIP_SUFFIX = new Set([
  'Benin', 'Burkina Faso', 'Burundi', 'Central African Republic', 'Chad', "Côte d'Ivoire",
  'Congo (Republic)', 'Congo (Democratic Republic)', 'Djibouti', 'Equatorial Guinea', 'Gabon',
  'Guinea', 'Luxembourg', 'Madagascar', 'Mali', 'Mauritania', 'Mauritius', 'Niger', 'Senegal',
  'Togo', 'Tunisia',
])

const SUFFIXES: [RegExp, string][] = [
  [/, Burkina Faso$/, ''],
  [/ Economic Prefecture$/, 'préfecture'],
  [/ Prefecture$/, 'préfecture'],
  [/ Province$/, 'province'],
  [/ [Rr]egion$/, 'région'],
  [/ Department$/, 'département'],
  [/ Governorate$/, 'gouvernorat'],
  [/ District$/, 'district'],
]

function stripSuffix(name: string): { base: string; kind: string } {
  for (const [re, kind] of SUFFIXES) {
    if (re.test(name)) return { base: name.replace(re, ''), kind }
  }
  return { base: name, kind: '' }
}

function luxembourgCanton(name: string): string | null {
  const m = name.match(/^Canton of (.+)$/)
  return m ? `Canton de ${m[1]}` : null
}

const cache = new Map<string, Record<string, string>>()

/** French labels for every region of a country (value → French name). */
export function regionLabelsFr(country: string): Record<string, string> {
  const hit = cache.get(country)
  if (hit) return hit
  const states = getStatesForCountry(country)
  const labels: Record<string, string> = {}
  const full = FULL[country] ?? {}
  if (STRIP_SUFFIX.has(country)) {
    const parts = states.map(s => ({ s, ...stripSuffix(s) }))
    const count = new Map<string, number>()
    for (const p of parts) count.set(p.base, (count.get(p.base) ?? 0) + 1)
    for (const p of parts) {
      labels[p.s] = full[p.s]
        ?? luxembourgCanton(p.s)
        ?? (count.get(p.base)! > 1 && p.kind ? `${p.base} (${p.kind})` : p.base)
    }
  } else {
    for (const s of states) labels[s] = full[s] ?? s
  }
  cache.set(country, labels)
  return labels
}

/** A stored region value shown in the given language. */
export function regionLabel(country: string, region: string, lang: 'en' | 'fr'): string {
  if (lang !== 'fr' || !region) return region
  return regionLabelsFr(country)[region] ?? region
}
