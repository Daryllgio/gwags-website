import type { Lang } from '@/lib/translations'

export interface NetworkOrg {
  slug: string
  name: { en: string; fr: string }
  logo?: string
  /** Optional separate asset sized for the wider profile-detail hero box; falls back to `logo` */
  logoHero?: string
  sector: { en: string; fr: string }
  country: { en: string; fr: string }
  description: { en: string; fr: string }
  bio: { en: string[]; fr: string[] }
  /** Detail-page placeholders — replace when the organization is confirmed */
  year: string
  website?: string
  instagram?: string
  linkedin?: string
  facebook?: string
}

export const NETWORK_ORGS: NetworkOrg[] = [
  {
    slug: 'junior-espoir-foundation',
    name: { en: 'Junior Espoir Foundation', fr: 'Fondation Junior Espoir' },
    logo: '/images/network/fondation-junior-espoir-card.png',
    logoHero: '/images/network/fondation-junior-espoir-hero.png',
    sector: { en: 'Child Welfare & Social Inclusion', fr: 'Bien-être de l’enfant et inclusion sociale' },
    country: { en: 'Cameroon', fr: 'Cameroun' },
    description: {
      en: 'The Junior Espoir Foundation is a Cameroonian organization that supports vulnerable children and their families and works to ensure that every child is accepted and fully included in society.',
      fr: "La Fondation Junior Espoir est une organisation camerounaise qui accompagne les enfants vulnérables et leurs familles et œuvre pour que chaque enfant soit accepté et pleinement inclus dans la société.",
    },
    bio: {
      en: [
        'The Junior Espoir Foundation was founded in memory of Junior, a child left with a disability after a coma. His family\'s experience revealed the barriers that children with disabilities or serious illnesses, and their families, face in Cameroon.',
        "The Foundation's mission is to help build a more inclusive society, one where every child takes their full place and is seen beyond their difference. Through social and community-based initiatives, it supports vulnerable children and their families with awareness campaigns, social support, and family assistance, while bringing communities and institutional partners together around lasting projects.",
      ],
      fr: [
        "La Fondation Junior Espoir est née en mémoire de Junior, un enfant dont la vie a basculé lorsqu’un coma l’a laissé en situation de handicap. Le parcours de sa famille a mis en lumière les obstacles que rencontrent au Cameroun les enfants en situation de handicap ou atteints de maladies graves, ainsi que leurs proches.",
        "La Fondation a pour mission de contribuer à la construction d’une société plus inclusive, où chaque enfant trouve pleinement sa place et est regardé au-delà de sa différence. À travers des actions sociales et communautaires, elle accompagne les enfants vulnérables et leurs familles par des campagnes de sensibilisation, le soutien social et l’aide aux familles, tout en fédérant les communautés et les partenaires institutionnels autour de projets durables.",
      ],
    },
    year: '2026',
    instagram: 'https://www.instagram.com/association.junior.espoir/',
    facebook: 'https://www.facebook.com/share/1CJFuy79nJ/',
  },
]

export const getOrg = (slug: string): NetworkOrg | undefined =>
  NETWORK_ORGS.find(o => o.slug === slug)

export const localized = (field: { en: string; fr: string }, lang: Lang): string =>
  field[lang]
