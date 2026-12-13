import 'server-only'
import { escapeHtml, renderBrandedEmail } from '@/lib/mail'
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
  fr: { reference: 'Référence', submitted: 'Soumis le', notProvided: 'Non renseigné', yes: 'Oui', no: 'Non', attached: 'en pièce jointe', storedAt: 'non joint ; chemin de stockage' },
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

const NAVY = '#0A1128'
const MUTED = '#6B6B6B'
const RULE = 'rgba(10,17,40,0.12)'

/* One field. The label sits above its value: a submission holds long answers
   (essays, addresses) and an inline "Label: value" wraps badly on a phone. */
function rowHtml([k, v]: Row): string {
  const value = escapeHtml(v).replace(/\n/g, '<br>')
  return `<tr><td style="padding:0 0 14px;">
      <div style="font-size:14px; font-weight:600; letter-spacing:0.04em; color:${MUTED}; margin:0 0 3px;">${escapeHtml(k)}</div>
      <div style="font-size:15px; line-height:1.6; color:${NAVY};">${value}</div>
    </td></tr>`
}

function sectionHtml(s: Section, first: boolean): string {
  const head = s.heading
    ? `<tr><td style="padding:${first ? '4px' : '18px'} 0 14px; ${first ? '' : `border-top:1px solid ${RULE};`}">
        <div style="font-size:14px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:${NAVY};">${escapeHtml(s.heading)}</div>
      </td></tr>`
    : ''
  return head + s.rows.map(rowHtml).join('')
}

export function buildNotification(lang: Lang, title: string, reference: string | null, sections: Section[]): { text: string; html: string } {
  const w = WORDS[lang]
  const ts = timestamp(lang)
  const textSections = sections.map(s => {
    const rows = s.rows.map(([k, v]) => (v.includes('\n') ? `${k}:\n${v}` : `${k}: ${v}`)).join('\n')
    return s.heading ? `${s.heading.toUpperCase()}\n${rows}` : rows
  })
  const refText = reference ? `${w.reference}: ${reference}\n\n` : ''
  const refHtml = reference
    ? `<p style="margin:0 0 20px; font-size:13px; color:${MUTED};">${escapeHtml(w.reference)}: ${escapeHtml(reference)}</p>`
    : ''
  const body = `
    <h1 style="margin:0 0 ${reference ? '6px' : '20px'}; font-size:20px; line-height:1.35; font-weight:600; color:${NAVY};">${escapeHtml(title)}</h1>
    ${refHtml}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;">
      ${sections.map((s, i) => sectionHtml(s, i === 0)).join('')}
    </table>
    <p style="margin:18px 0 0; font-size:12px; color:${MUTED};">${escapeHtml(w.submitted)}: ${escapeHtml(ts)}</p>`
  return {
    text: `${title.toUpperCase()}\n\n${refText}${textSections.join('\n\n')}\n\n${w.submitted}: ${ts}`,
    html: renderBrandedEmail(body),
  }
}
