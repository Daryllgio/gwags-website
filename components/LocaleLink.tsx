'use client'
import NextLink from 'next/link'
import { forwardRef, type ComponentProps } from 'react'
import { useLocalizePath } from '@/lib/useLang'

/* Drop-in replacement for next/link that keeps visitors in their language:
   internal paths get the /fr prefix on the French site. External URLs,
   anchors, API routes and files are left untouched. */
const LocaleLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof NextLink>>(function LocaleLink({ href, ...rest }, ref) {
  const localize = useLocalizePath()
  const target = typeof href === 'string' ? localize(href) : href
  return <NextLink ref={ref} href={target} {...rest} />
})

export default LocaleLink
