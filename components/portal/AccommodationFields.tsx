'use client'
import SearchableDropdown from '@/components/SearchableDropdown'
import { SectionHeading, ArcField } from '@/components/portal/Portal'
import { CAMEROON_REGIONS, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'
import type { AccommodationAnswers, AccommodationRow } from '@/lib/portal/accommodation'
import { t, type Lang } from '@/lib/translations'

/* Accommodation section of the Applicant Information step (Scholars and
   Research): any number of region + city rows, or a "no accommodation" box. */
export default function AccommodationFields({ lang, value, onChange, errors }: {
  lang: Lang
  value: AccommodationAnswers
  onChange: (next: AccommodationAnswers) => void
  errors: Record<string, string>
}) {
  const copy = t[lang].portal.accommodation
  const c = t[lang].common
  const none = !!value.noAccommodation
  const rows: AccommodationRow[] = value.accommodations?.length ? value.accommodations : [{}]
  const setRow = (i: number, patch: AccommodationRow) => onChange({ ...value, accommodations: rows.map((r, j) => j === i ? { ...r, ...patch } : r) })

  return (<>
    <SectionHeading>{copy.heading}</SectionHeading>
    <p className="arc-body-text">{copy.intro}</p>
    {!none && (<>
      {rows.map((r, i) => (
        <div key={i}>
          {i > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
              <button type="button" className="arc-text-btn" onClick={() => onChange({ ...value, accommodations: rows.filter((_, j) => j !== i) })}>{copy.remove} &times;</button>
            </div>
          )}
          <div className="arc-field-row">
            <ArcField label={copy.region} req error={errors[`acc_${i}_region`]}>
              <SearchableDropdown error={!!errors[`acc_${i}_region`]} searchable={false} options={CAMEROON_REGIONS} labels={lang === 'fr' ? CAMEROON_REGIONS_LABELS_FR : undefined}
                value={r.region ?? ''} onChange={v => setRow(i, { region: v })} placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'} noMatchesText={c.noMatches} />
            </ArcField>
            <ArcField label={copy.city} req error={errors[`acc_${i}_city`]}>
              <input className="arc-input" value={r.city ?? ''} onChange={e => setRow(i, { city: e.target.value })} />
            </ArcField>
          </div>
        </div>
      ))}
      <button type="button" className="arc-add-btn" onClick={() => onChange({ ...value, accommodations: [...rows, {}] })}>+ {copy.add}</button>
    </>)}
    <label className="arc-check" style={{ marginTop: 16 }}>
      <input type="checkbox" checked={none} onChange={e => onChange({ ...value, noAccommodation: e.target.checked })} />
      <span>{copy.none}</span>
    </label>
  </>)
}
