'use client'
import SearchableDropdown from '@/components/SearchableDropdown'
import { SectionHeading, ArcField } from '@/components/portal/Portal'
import { CAMEROON_REGIONS, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'
import type { AccommodationAnswers, AccommodationRow } from '@/lib/portal/accommodation'
import { t, type Lang } from '@/lib/translations'

/* Accommodation section of the Applicant Information step (Scholars and
   Foretia Fellows): any number of region + city rows, at least one required. */
export default function AccommodationFields({ lang, program, value, onChange, errors }: {
  lang: Lang
  /** Picks the intro: internship placements (Scholars) or research placements (Foretia Fellows). */
  program: 'scholars' | 'fellows'
  value: AccommodationAnswers
  onChange: (next: AccommodationAnswers) => void
  errors: Record<string, string>
}) {
  const copy = t[lang].portal.accommodation
  const c = t[lang].common
  const rows: AccommodationRow[] = value.accommodations?.length ? value.accommodations : [{}]
  const setRow = (i: number, patch: AccommodationRow) => onChange({ ...value, accommodations: rows.map((r, j) => j === i ? { ...r, ...patch } : r) })

  return (<>
    <SectionHeading>{copy.heading}</SectionHeading>
    <p className="arc-body-text arc-acc-intro">{copy.intro[program]}</p>
    {rows.map((r, i) => (
      <div key={i}>
        {i > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
            <button type="button" className="arc-text-btn" onClick={() => onChange({ ...value, accommodations: rows.filter((_, j) => j !== i) })}>{copy.remove} &times;</button>
          </div>
        )}
        <div className="arc-field-row">
          <ArcField label={copy.region} req error={errors[`acc_${i}_region`]}>
            <div className="arc-acc-region">
              <SearchableDropdown error={!!errors[`acc_${i}_region`]} searchable={false} options={CAMEROON_REGIONS} labels={lang === 'fr' ? CAMEROON_REGIONS_LABELS_FR : undefined}
                value={r.region ?? ''} onChange={v => setRow(i, { region: v })} placeholder={lang === 'fr' ? 'S\u00e9lectionner...' : 'Select...'} noMatchesText={c.noMatches} />
            </div>
          </ArcField>
          <ArcField label={copy.city} req error={errors[`acc_${i}_city`]}>
            <input className="arc-input" value={r.city ?? ''} onChange={e => setRow(i, { city: e.target.value })} />
          </ArcField>
        </div>
      </div>
    ))}
    <button type="button" className="arc-add-btn" onClick={() => onChange({ ...value, accommodations: [...rows, {}] })}>+ {copy.add}</button>
  </>)
}
