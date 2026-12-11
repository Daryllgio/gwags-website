import { permanentRedirect } from 'next/navigation'
import { isLocale, localizePath } from '@/lib/i18n'

/* The Mission and Vision content now lives on How We Work. This address is
   kept so existing links (including old shares and search results) land on
   that section, in the visitor's language. */
export default function OurRoleMoved({ params }: { params: { lang: string } }) {
  permanentRedirect(localizePath('/about/how-we-work#vision-mission', isLocale(params.lang) ? params.lang : 'en'))
}
