'use client'
import Link from '@/components/LocaleLink'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'
import WordCountTextarea from '@/components/WordCountTextarea'
import FileUploadField from '@/components/FileUploadField'
import SearchableDropdown from '@/components/SearchableDropdown'
import MultiSelectDropdown from '@/components/MultiSelectDropdown'
import MonthYearField from '@/components/MonthYearField'
import { PortalFrame, SectionHeading, ArcField, Req, ReviewBlock, ReviewRow, ExpandableText } from '@/components/portal/Portal'
import { usePortal } from '@/components/portal/usePortal'
import AccommodationFields from '@/components/portal/AccommodationFields'
import { accommodationLines } from '@/lib/portal/accommodation'
import { YEAR_OF_STUDY, YEAR_OF_STUDY_LABELS_FR, SCHOLARS_REFERRAL, SCHOLARS_REFERRAL_LABELS_FR, CAMEROON_REGIONS, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'
import { SCHOLARS_PROGRAM_TYPES, LONG_CYCLE_YEARS, SCHOLARS_RESPONSE_LIMIT, scholarsIneligible, type ScholarsCondition, type FieldError } from '@/lib/portal/programs'

const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png'
const MAX_FILE = 5 * 1024 * 1024

export default function ScholarsApplicationPage() {
  const [lang, toggleLang] = useLang()
  const en = lang === 'en'
  const pc = t[lang].portal
  const s = t[lang].scholarsPortal
  const f = t[lang].scholarsApplicationPage
  const c = t[lang].common

  const message = (e: FieldError) => e.kind === 'limit' ? (en ? 'This response exceeds the word limit.' : 'Cette réponse dépasse la limite de mots.') : pc.required
  const P = usePortal('scholars', { message, errorText: pc.review.error, lang })
  const { answers: a, setPart, errors, active } = P
  const el = a.eligibility ?? {}, info = a.applicantInfo ?? {}, edu = a.education ?? {}, w = a.writtenResponse ?? {}
  const transcriptName = a.files?.transcript?.originalFilename ?? ''

  const stepLabels = [s.steps.eligibility, s.steps.applicantInfo, s.steps.education, s.steps.writtenResponse, s.steps.review]
  const selectPh = en ? 'Select...' : 'Sélectionner...'
  const dash = '—'
  const v = (x?: string) => (x && x.trim() ? x : dash)
  const refLabel = (x: string) => x === 'Other' && el.referralOther?.trim() ? `${en ? 'Other' : 'Autre'}: ${el.referralOther}` : (en ? x : SCHOLARS_REFERRAL_LABELS_FR[x] ?? x)
  const mmyy = (x?: string) => x && /^\d{4}-\d{2}$/.test(x) ? `${x.slice(5)} / ${x.slice(0, 4)}` : dash
  const yearLabel = (x?: string) => v(x && !en ? YEAR_OF_STUDY_LABELS_FR[x] ?? x : x)
  // [[text]] links to the Eligibility section of the FAQ.
  const withFaqLink = (text: string) => text.split(/\[\[(.+?)\]\]/g).map((part, k) => k % 2
    ? <Link key={k} href="/initiatives/scholars/faq#section-A" style={{ color: 'inherit', textDecoration: 'underline', fontWeight: 500 }}>{part}</Link>
    : part)
  // Answers that rule the applicant out, listed at the bottom once the step is validated.
  const ruledOut = scholarsIneligible(el)
  const condition = (key: ScholarsCondition) => (
    <div className="arc-elig-item" key={key}>
      <p className="arc-body-text" style={{ margin: '0 0 8px' }}>{s.eligibility.conditions[key]} <Req /></p>
      <SearchableDropdown error={!!errors[`cond_${key}`]} searchable={false} options={['yes', 'no']} labels={{ yes: c.yes, no: c.no }}
        value={el.conditions?.[key] ?? ''} onChange={val => setPart('eligibility', { conditions: { ...el.conditions, [key]: val as 'yes' | 'no' } })}
        placeholder={selectPh} noMatchesText={c.noMatches} />
      {errors[`cond_${key}`] && <p className="arc-field-error">{errors[`cond_${key}`]}</p>}
    </div>
  )
  const programTypeText = el.programType ? (s.eligibility.programTypes as Record<string, string>)[el.programType] ?? el.programType : dash
  const longCycleYearText = el.longCycleYear ? (s.eligibility.longCycleYears as Record<string, string>)[el.longCycleYear] ?? el.longCycleYear : dash

  return (
    <PortalFrame P={P} lang={lang} toggleLang={toggleLang} copy={pc} programName={s.program} stepLabels={stepLabels} gateStepLabel
      resources={[{ label: pc.programPage, href: '/initiatives/scholars' }, { label: pc.faq, href: '/initiatives/scholars/faq' }]}
      attention={!transcriptName && (P.draft?.currentStep ?? 0) > 2 ? [2] : []}>

      {active === 0 && (<>
        <h1 className="arc-page-title">{s.steps.eligibility}</h1>
        <p className="arc-page-sub">{pc.saveNotice}</p>
        <SectionHeading>{en ? 'Conditions' : 'Conditions'}</SectionHeading>
        <p className="arc-body-text">{s.eligibility.intro}</p>
        <p className="arc-hint arc-defer-note"><strong>{pc.noteLabel}</strong> {withFaqLink(s.eligibility.faqNotice)}</p>
        {(['citizen', 'enrolled'] as ScholarsCondition[]).map(condition)}
        <div className="arc-elig-item">
          <p className="arc-body-text" style={{ margin: '0 0 8px' }}>{s.eligibility.programTypeLabel} <Req /></p>
          <SearchableDropdown error={!!errors.programType} searchable={false} options={[...SCHOLARS_PROGRAM_TYPES]} labels={s.eligibility.programTypes}
            value={el.programType ?? ''} onChange={val => setPart('eligibility', { programType: val, longCycleYear: val === 'longCycle' ? el.longCycleYear : '' })}
            placeholder={selectPh} noMatchesText={c.noMatches} />
          {errors.programType && <p className="arc-field-error">{errors.programType}</p>}
        </div>
        {el.programType === 'longCycle' && (
          <div className="arc-elig-item">
            <p className="arc-body-text" style={{ margin: '0 0 8px' }}>{s.eligibility.longCycleYearLabel} <Req /></p>
            <SearchableDropdown error={!!errors.longCycleYear} searchable={false} options={[...LONG_CYCLE_YEARS]} labels={s.eligibility.longCycleYears}
              value={el.longCycleYear ?? ''} onChange={val => setPart('eligibility', { longCycleYear: val })}
              placeholder={selectPh} noMatchesText={c.noMatches} />
            {errors.longCycleYear && <p className="arc-field-error">{errors.longCycleYear}</p>}
          </div>
        )}
        {(['goodStanding'] as ScholarsCondition[]).map(condition)}
        <SectionHeading>{s.eligibility.referralHeading}</SectionHeading>
        <p className="arc-body-text">{s.eligibility.referralLabel} <Req /></p>
        <div className="arc-field">
          <MultiSelectDropdown options={SCHOLARS_REFERRAL} values={el.referrals ?? []} onChange={vals => setPart('eligibility', { referrals: vals })}
            labels={en ? undefined : SCHOLARS_REFERRAL_LABELS_FR} removeLabel={c.remove} placeholder={selectPh} noMatchesText={c.noMatches} error={!!errors.referrals}
            belowTrigger={(el.referrals ?? []).includes('Other') ? (<>
              <input className="arc-input" style={{ marginTop: 8 }} placeholder={c.otherSpecify} value={el.referralOther ?? ''} onChange={e => setPart('eligibility', { referralOther: e.target.value })} />
              {errors.referralOther && <p className="arc-field-error">{errors.referralOther}</p>}
            </>) : undefined} />
          {errors.referrals && <p className="arc-field-error">{errors.referrals}</p>}
        </div>
        {P.ineligible && ruledOut.length > 0 && (
          <div className="arc-error-box arc-elig-result" role="alert">
            <p>{s.eligibility.ineligible}</p>
            <ul>{ruledOut.map(k => <li key={k}>{(s.eligibility.notes as Record<string, string>)[k]}</li>)}</ul>
            <p>{withFaqLink(s.eligibility.ineligibleMore)}</p>
          </div>
        )}
      </>)}

      {active === 1 && (<>
        <h1 className="arc-page-title">{s.steps.applicantInfo}</h1>
        <p className="arc-page-sub">{pc.saveNotice}</p>
        <SectionHeading>{s.applicant.personal}</SectionHeading>
        <div className="arc-field-row">
          <ArcField label={f.labels.firstName} req error={errors.firstName}><input className="arc-input" value={info.firstName ?? ''} onChange={e => setPart('applicantInfo', { firstName: e.target.value })} /></ArcField>
          <ArcField label={f.labels.lastName} req error={errors.lastName}><input className="arc-input" value={info.lastName ?? ''} onChange={e => setPart('applicantInfo', { lastName: e.target.value })} /></ArcField>
        </div>
        <SectionHeading>{s.applicant.contact}</SectionHeading>
        <div className="arc-field-row">
          <ArcField label={f.labels.email} req><input className="arc-input" type="email" value={P.draft?.email ?? ''} readOnly /></ArcField>
          <ArcField label={f.labels.phone} req error={errors.phone}><input className="arc-input" type="tel" value={info.phone ?? ''} onChange={e => setPart('applicantInfo', { phone: e.target.value })} /></ArcField>
        </div>
        <AccommodationFields program="scholars" lang={lang} value={info} onChange={next => setPart('applicantInfo', next)} errors={errors} />
      </>)}

      {active === 2 && (<>
        <h1 className="arc-page-title">{s.steps.education}</h1>
        <p className="arc-page-sub">{s.education.intro}</p>
        <SectionHeading>{s.education.current}</SectionHeading>
        <ArcField label={f.labels.university} req error={errors.university}><input className="arc-input" value={edu.university ?? ''} onChange={e => setPart('education', { university: e.target.value })} /></ArcField>
        <div className="arc-field-row">
          <ArcField label={f.labels.fieldOfStudy} req error={errors.fieldOfStudy}><input className="arc-input" value={edu.fieldOfStudy ?? ''} onChange={e => setPart('education', { fieldOfStudy: e.target.value })} /></ArcField>
          <ArcField label={f.labels.yearOfStudy} req error={errors.yearOfStudy}>
            <SearchableDropdown error={!!errors.yearOfStudy} searchable={false} options={YEAR_OF_STUDY} labels={en ? undefined : YEAR_OF_STUDY_LABELS_FR} value={edu.yearOfStudy ?? ''} onChange={val => setPart('education', { yearOfStudy: val })} placeholder={f.yearOfStudyPlaceholder} noMatchesText={c.noMatches} />
          </ArcField>
        </div>
        <div className="arc-field-row">
          <ArcField label={en ? 'Start Date' : 'Date de d\u00e9but'} req error={errors.startDate}>
            <MonthYearField value={edu.startDate ?? ''} onChange={val => setPart('education', { startDate: val })} lang={lang} />
          </ArcField>
          <ArcField label={en ? 'Expected Graduation Date' : 'Date pr\u00e9vue d\u2019obtention du dipl\u00f4me'} req error={errors.endDate}>
            <MonthYearField value={edu.endDate ?? ''} onChange={val => setPart('education', { endDate: val })} lang={lang} minValue={edu.startDate} />
          </ArcField>
        </div>
        <div className="arc-field-row">
          <ArcField label={en ? 'Region' : 'R\u00e9gion'} req error={errors.region}>
            <SearchableDropdown error={!!errors.region} searchable={false} options={CAMEROON_REGIONS} labels={en ? undefined : CAMEROON_REGIONS_LABELS_FR} value={edu.region ?? ''} onChange={val => setPart('education', { region: val })} placeholder={selectPh} noMatchesText={c.noMatches} />
          </ArcField>
          <ArcField label={en ? 'City' : 'Ville'} req error={errors.city}><input className="arc-input" value={edu.city ?? ''} onChange={e => setPart('education', { city: e.target.value })} /></ArcField>
        </div>
        <SectionHeading>{f.labels.transcript} <Req /></SectionHeading>
        <p className="arc-hint">{s.education.transcriptHelp}</p>
        {!transcriptName && <p className="arc-hint arc-defer-note"><strong>{pc.noteLabel}</strong> {pc.transcriptNote}</p>}
        <FileUploadField file={null} onChange={file => P.upload('transcript', file)} accept={ACCEPT} formatsLabel="PDF, DOC, DOCX, JPG, PNG" maxSizeBytes={MAX_FILE} maxSizeLabel="5MB"
          chooseLabel={transcriptName ? (en ? 'Replace file' : 'Remplacer le fichier') : (en ? 'Choose a file' : 'Choisir un fichier')} removeLabel={c.remove}
          invalidTypeError={c.fileInvalidType} tooLargeError={c.fileTooLarge} />
        {transcriptName && <p className="arc-uploaded">{'✓'} {transcriptName}</p>}
        {errors.transcript && <p className="arc-field-error">{errors.transcript}</p>}
      </>)}

      {active === 3 && (<>
        <h1 className="arc-page-title">{s.steps.writtenResponse}</h1>
        <p className="arc-page-sub">{pc.saveNotice}</p>
        <SectionHeading>{s.written.title} <Req /></SectionHeading>
        <p className="arc-body-text">{s.written.prompt} <span style={{ fontWeight: 500 }}>({en ? 'Limit' : 'Limite'}: {SCHOLARS_RESPONSE_LIMIT} {c.words})</span></p>
        <WordCountTextarea value={w.text ?? ''} onChange={val => setPart('writtenResponse', { text: val })} maxWords={SCHOLARS_RESPONSE_LIMIT} wordsLabel={c.words} rows={12} error={!!errors.text} />
        {errors.text && <p className="arc-field-error">{errors.text}</p>}
        <SectionHeading id="ambassador">{s.written.ambassadorHeading} <Req /></SectionHeading>
        <label className="arc-check">
          <input type="checkbox" checked={!!w.ambassadorInterest} onChange={e => setPart('writtenResponse', { ambassadorInterest: e.target.checked })} />
          <span>{f.ambassadorCommitment}</span>
        </label>
        {errors.ambassador && <p className="arc-field-error">{errors.ambassador}</p>}
      </>)}

      {active === 4 && (<>
        {!P.submitted && (<>
          <h1 className="arc-page-title">{pc.review.heading}</h1>
          <p className="arc-page-sub">{pc.review.intro}</p>
        </>)}
        <ReviewBlock title={s.steps.eligibility} editLabel={pc.edit} onEdit={() => P.edit(0)}>
          <dl className="arc-rv-list">
            <ReviewRow k="Conditions" v={en ? 'All conditions confirmed' : 'Toutes les conditions confirmées'} />
            <ReviewRow k={s.eligibility.programTypeLabel} v={programTypeText} />
            {el.programType === 'longCycle' && <ReviewRow k={s.eligibility.longCycleYearLabel} v={longCycleYearText} />}
            <ReviewRow k={f.labels.referral} v={(el.referrals ?? []).length ? el.referrals!.map(refLabel).join(', ') : dash} />
          </dl>
        </ReviewBlock>
        <ReviewBlock title={s.steps.applicantInfo} editLabel={pc.edit} onEdit={() => P.edit(1)}>
          <dl className="arc-rv-list">
            <ReviewRow k={f.labels.firstName} v={v(info.firstName)} />
            <ReviewRow k={f.labels.lastName} v={v(info.lastName)} />
            <ReviewRow k={f.labels.email} v={v(P.draft?.email)} />
            <ReviewRow k={f.labels.phone} v={v(info.phone)} />
            <ReviewRow k={pc.accommodation.heading} v={(() => { const l = accommodationLines(info, r => en ? r : CAMEROON_REGIONS_LABELS_FR[r] ?? r); return l.length ? l.map((x, i) => <span key={i} style={{ display: 'block' }}>{x}</span>) : dash })()} />
          </dl>
        </ReviewBlock>
        <ReviewBlock title={s.steps.education} editLabel={pc.edit} onEdit={() => P.edit(2)}>
          <dl className="arc-rv-list">
            <ReviewRow k={f.labels.university} v={v(edu.university)} />
            <ReviewRow k={f.labels.fieldOfStudy} v={v(edu.fieldOfStudy)} />
            <ReviewRow k={f.labels.yearOfStudy} v={yearLabel(edu.yearOfStudy)} />
            <ReviewRow k={en ? 'Start Date' : 'Date de d\u00e9but'} v={mmyy(edu.startDate)} />
            <ReviewRow k={en ? 'Expected Graduation Date' : 'Date pr\u00e9vue d\u2019obtention du dipl\u00f4me'} v={mmyy(edu.endDate)} />
            <ReviewRow k={en ? 'Region' : 'R\u00e9gion'} v={v(edu.region && !en ? CAMEROON_REGIONS_LABELS_FR[edu.region] ?? edu.region : edu.region)} />
            <ReviewRow k={en ? 'City' : 'Ville'} v={v(edu.city)} />
            <ReviewRow k={f.labels.transcript} v={transcriptName || <span className="arc-rv-missing">{pc.notUploaded}</span>} />
          </dl>
        </ReviewBlock>
        <ReviewBlock title={s.steps.writtenResponse} editLabel={pc.edit} onEdit={() => P.edit(3)}>
          <h3 className="arc-rv-sub">{s.written.title}</h3>
          <p className="arc-rv-prompt arc-rv-prompt-written">{s.written.prompt}</p>
          <ExpandableText text={w.text} empty={dash} moreLabel={pc.seeMore} lessLabel={pc.seeLess} />
        </ReviewBlock>
        <ReviewBlock title={s.written.ambassadorHeading} editLabel={pc.edit} onEdit={() => P.edit(3, 'ambassador')}>
          <p className="arc-rv-prompt">{f.ambassadorCommitment}</p>
          <p className="arc-rv-text">{w.ambassadorInterest ? (en ? 'Accepted' : 'Accept\u00e9') : <span className="arc-rv-missing">{en ? 'Not accepted' : 'Non accept\u00e9'}</span>}</p>
        </ReviewBlock>
      </>)}
    </PortalFrame>
  )
}
