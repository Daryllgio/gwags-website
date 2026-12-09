import { redirect } from 'next/navigation'
import { isLocale, localizePath } from '@/lib/i18n'

export default function DonatePage({ params }: { params: { lang: string } }) {
  redirect(localizePath('/get-involved?action=donate', isLocale(params.lang) ? params.lang : 'en'))
}
