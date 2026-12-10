import 'server-only'
import { escapeHtml } from '@/lib/mail'
import type { Lang } from '@/lib/translations'

/* Builds the internal notification email for a form submission in the
   language the form was filled in. Callers pass the form's own labels
   (t[lang]...) and answers already translated with the form's option labels,
   grouped by the form's sections in the form's order, so the email reads
   like the form the person filled in. */

export type Row = [label: string, value: string]
export type Section = { heading?: string; rows: Row[] }

const WORDS = {
  en: { reference: 'Reference', submitted: 'Submitted', notProvided: 'Not provided', yes: 'Yes', no: 'No', attached: 'attached', storedAt: 'not attached; stored at' },
  fr: { reference: 'Référence', submitted: 'Soumis le', notProvided: 'Non renseigné', yes: 'Oui', no: 'Non', attached: 'en pièce jointe', storedAt: 'non joint ; stocké à' },
} as const

export const notifyWords = (lang: Lang) => WORDS[lang]

export const asLang = (x: unknown): Lang => (x === 'fr' ? 'fr' : 'en')

/** Option value (stored in English) shown with the form's label for that language. */
export function optLabel(value: string, lang: Lang, labelsFr?: Record<string, string>): string {
  return lang === 'fr' ? labelsFr?.[value] ?? value : value
}

/** Several option values, with "Other" replaced by the applicant's own text. */
export function optList(values: string[], lang: Lang, labelsFr?: Record<string, string>, otherText?: string | null): string {
  return values
    .map(v => (v === 'Other' && otherText?.trim() ? otherText.trim() : optLabel(v, lang, labelsFr)))
    .join(', ')
}

/** "file.pdf (attached)", or its storage path when it couldn't be attached. */
export function fileLine(lang: Lang, filename: string, attached: boolean, pathname: string): string {
  const w = WORDS[lang]
  return attached ? `${filename} (${w.attached})` : `${filename} (${w.storedAt} ${pathname})`
}

/** "2027-03-15" → "March 15, 2027" / "15 mars 2027". Other values pass through. */
export function dateLabel(iso: string, lang: Lang): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const d = new Date(`${iso}T12:00:00Z`)
  return d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

function timestamp(lang: Lang): string {
  const formatted = new Date().toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'UTC',
  })
  return `${formatted} UTC`
}

export function buildNotification(lang: Lang, title: string, reference: string | null, sections: Section[]): { text: string; html: string } {
  const w = WORDS[lang]
  const ts = timestamp(lang)
  const textSections = sections.map(s => {
    const rows = s.rows.map(([k, v]) => (v.includes('\n') ? `${k}:\n${v}` : `${k}: ${v}`)).join('\n')
    return s.heading ? `${s.heading.toUpperCase()}\n${rows}` : rows
  })
  const htmlSections = sections.map(s => {
    const rows = s.rows
      .map(([k, v]) => `<p style="margin:0 0 6px;"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v).replace(/\n/g, '<br>')}</p>`)
      .join('\n')
    return s.heading ? `<h3 style="margin:20px 0 8px;">${escapeHtml(s.heading)}</h3>\n${rows}` : rows
  })
  const refText = reference ? `${w.reference}: ${reference}\n\n` : ''
  const refHtml = reference ? `<p><strong>${escapeHtml(w.reference)}:</strong> ${escapeHtml(reference)}</p>\n` : ''
  return {
    text: `${title.toUpperCase()}\n\n${refText}${textSections.join('\n\n')}\n\n${w.submitted}: ${ts}`,
    html: `<h2>${escapeHtml(title)}</h2>\n${refHtml}${htmlSections.join('\n')}\n<hr />\n<p style="color:#888;font-size:12px;">${escapeHtml(w.submitted)}: ${escapeHtml(ts)}</p>`,
  }
}
