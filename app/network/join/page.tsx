'use client'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'
import SearchableDropdown from '@/components/SearchableDropdown'
import MultiSelectDropdown from '@/components/MultiSelectDropdown'
import RegionStateField from '@/components/RegionStateField'
import YearField from '@/components/YearField'
import CountryCodeField from '@/components/CountryCodeField'
import SocialMediaRows from '@/components/SocialMediaRows'
import FileUploadField from '@/components/FileUploadField'
import WordCountTextarea from '@/components/WordCountTextarea'
import { PortalFrame, SectionHeading, ArcField, Req, ReviewBlock, ReviewRow, ExpandableText } from '@/components/portal/Portal'
import { usePortal } from '@/components/portal/usePortal'
import { COUNTRIES, COUNTRY_LABELS_FR } from '@/lib/countries'
import { FUND_SECTORS, FUND_SECTOR_LABELS_FR, NETWORK_REFERRAL, NETWORK_REFERRAL_LABELS_FR, ORGANIZATION_SIZE } from '@/lib/formOptions'
import { getDialCode } from '@/lib/locations'
import { NETWORK_LIMITS, type FieldError } from '@/lib/portal/programs'

const DOC_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png'
const MAX_FILE = 5 * 1024 * 1024

export default function NetworkJoinPage() {
  const [lang, toggleLang] = useLang()
  const en = lang === 'en'
  const pc = t[lang].portal
  const n = t[lang].networkPortal
  const f = t[lang].networkJoinPage
  const c = t[lang].common

  const message = (e: FieldError) =>
    e.kind === 'limit' ? (en ? 'This response exceeds the word limit.' : 'Cette réponse dépasse la limite de mots.')
      : e.kind === 'invalid' ? (e.field === 'yearEstablished' ? n.invalidYear : n.invalidEmail)
        : pc.required
  const P = usePortal('network', { message, errorText: pc.review.error, lang })
  const { answers: a, setPart, errors, active } = P
  const o = a.organization ?? {}, ct = a.contact ?? {}, b = a.about ?? {}
  const legalName = a.files?.legalDoc?.originalFilename ?? ''

  const stepLabels = [n.steps.organization, n.steps.contact, n.steps.about, n.steps.review]
  const dash = '—'
  const v = (x?: string) => (x && x.trim() ? x : dash)
  const withOther = (list: string[] = [], other: string | undefined, fr: Record<string, string>) =>
    list.length ? list.map(x => x === 'Other' && other?.trim() ? `${en ? 'Other' : 'Autre'}: ${other}` : (en ? x : fr[x] ?? x)).join(', ') : dash
  const phone = (country?: string, num?: string) => num?.trim() ? `${getDialCode(country || 'Cameroon')} ${num.trim()}` : dash
  const qs = [['q1', f.labels.q1], ['q2', f.labels.q2], ['q3', f.labels.q3]] as const

  return (
    <PortalFrame P={P} lang={lang} toggleLang={toggleLang} copy={pc} programName={n.program} stepLabels={stepLabels}
      resources={[{ label: pc.programPage, href: '/network' }]}>

      {active === 0 && (<>
        <h1 className="arc-page-title">{n.steps.organization}</h1>
        <p className="arc-page-sub">{n.organization.intro} {pc.saveNotice}</p>
        <SectionHeading>{n.organization.details}</SectionHeading>
        <ArcField label={f.labels.orgName} req error={errors.orgName}><input className="arc-input" value={o.orgName ?? ''} onChange={e => setPart('organization', { orgName: e.target.value })} /></ArcField>
        <div className="arc-field-row">
          <ArcField label={f.labels.yearEstablished} req error={errors.yearEstablished}>
            <YearField value={o.yearEstablished ?? ''} onChange={val => setPart('organization', { yearEstablished: val })} error={!!errors.yearEstablished} placeholder={c.yearPlaceholder} />
          </ArcField>
          <ArcField label={f.labels.teamSize} req error={errors.teamSize}>
            <SearchableDropdown searchable={false} options={ORGANIZATION_SIZE} value={o.teamSize ?? ''} onChange={val => setPart('organization', { teamSize: val })} error={!!errors.teamSize} placeholder={c.selectPlaceholder} noMatchesText={c.noMatches} />
          </ArcField>
        </div>
        <ArcField label={f.labels.sector} req error={errors.sectors || errors.sectorOther}>
          <MultiSelectDropdown options={FUND_SECTORS} values={o.sectors ?? []} onChange={vals => setPart('organization', { sectors: vals, ...(vals.includes('Other') ? {} : { sectorOther: '' }) })}
            error={!!errors.sectors} labels={en ? undefined : FUND_SECTOR_LABELS_FR} placeholder={c.searchPlaceholder} removeLabel={c.remove} noMatchesText={c.noMatches}
            belowTrigger={(o.sectors ?? []).includes('Other') ? (<>
              <input className="arc-input" style={{ marginTop: 8 }} placeholder={c.otherSpecify} value={o.sectorOther ?? ''} onChange={e => setPart('organization', { sectorOther: e.target.value })} />
              <p className="arc-hint" style={{ margin: '6px 0 0' }}>{f.sectorOtherHelper}</p>
            </>) : undefined} />
        </ArcField>

        <SectionHeading>{n.organization.location}</SectionHeading>
        <div className="arc-field-row">
          <ArcField label={f.labels.country} req error={errors.country}>
            <SearchableDropdown options={COUNTRIES} value={o.country ?? ''} onChange={val => setPart('organization', { country: val, region: '', city: '' })} error={!!errors.country} labels={en ? undefined : COUNTRY_LABELS_FR} placeholder={c.searchPlaceholder} noMatchesText={c.noMatches} />
          </ArcField>
          <ArcField label={f.labels.region} req error={errors.region}>
            <RegionStateField country={o.country ?? ''} value={o.region ?? ''} onChange={val => setPart('organization', { region: val })} error={!!errors.region} searchPlaceholder={c.searchPlaceholder} noMatchesText={c.noMatches} textPlaceholder={f.regionTextPlaceholder} disabledPlaceholder={c.selectCountryFirst} />
          </ArcField>
        </div>
        <ArcField label={f.labels.city} req error={errors.city}>
          <input className="arc-input" value={o.city ?? ''} onChange={e => setPart('organization', { city: e.target.value })} disabled={!o.country || !o.region}
            placeholder={!o.country ? c.selectCountryFirst : (!o.region ? c.selectRegionFirst : undefined)} />
        </ArcField>

        <SectionHeading>{n.organization.legal}</SectionHeading>
        <ArcField label={f.labels.legalStatusQuestion} req error={errors.legalStatus}>
          <SearchableDropdown searchable={false} options={['yes', 'no']} value={o.legalStatus ?? ''} onChange={val => setPart('organization', { legalStatus: val as 'yes' | 'no' })} error={!!errors.legalStatus} labels={{ yes: c.yes, no: c.no }} placeholder={c.selectPlaceholder} noMatchesText={c.noMatches} />
        </ArcField>
        {o.legalStatus === 'yes' && (<>
          <p className="arc-hint">{f.legalDocHelperText}</p>
          <FileUploadField file={null} onChange={file => P.upload('legalDoc', file)} accept={DOC_ACCEPT} formatsLabel="PDF, DOC, DOCX, JPG, PNG" maxSizeBytes={MAX_FILE} maxSizeLabel="5MB"
            chooseLabel={legalName ? (en ? 'Replace file' : 'Remplacer le fichier') : (en ? 'Choose a file' : 'Choisir un fichier')} removeLabel={c.remove}
            invalidTypeError={c.fileInvalidType} tooLargeError={c.fileTooLarge} />
          {legalName && <p className="arc-uploaded">{'✓'} {legalName}</p>}
          {errors.legalDoc && <p className="arc-field-error">{errors.legalDoc}</p>}
        </>)}

        <SectionHeading>{n.organization.online}</SectionHeading>
        <div className="arc-field-row">
          <ArcField label={f.labels.orgEmail} error={errors.orgEmail}><input className="arc-input" type="email" value={o.orgEmail ?? ''} onChange={e => setPart('organization', { orgEmail: e.target.value })} /></ArcField>
          <ArcField label={f.labels.orgPhone}>
            <div className="arc-phone-row">
              <CountryCodeField value={o.orgPhoneCountry || 'Cameroon'} onChange={val => setPart('organization', { orgPhoneCountry: val })} lang={lang} noMatchesText={c.noMatches} />
              <input className="arc-input" type="tel" value={o.orgPhone ?? ''} onChange={e => setPart('organization', { orgPhone: e.target.value })} />
            </div>
          </ArcField>
        </div>
        <ArcField label={f.labels.website}><input className="arc-input" type="url" placeholder="https://" value={o.website ?? ''} onChange={e => setPart('organization', { website: e.target.value })} /></ArcField>
        <ArcField label={f.labels.socialMedia}>
          <SocialMediaRows rows={o.socialMedia?.length ? o.socialMedia : [{ platform: '', url: '' }]} onChange={rows => setPart('organization', { socialMedia: rows })}
            addLabel={c.addAnother} removeLabel={c.remove} platformPlaceholder={c.platformPlaceholder} urlPlaceholder={c.urlPlaceholder} noMatchesText={c.noMatches} />
        </ArcField>
      </>)}

      {active === 1 && (<>
        <h1 className="arc-page-title">{n.steps.contact}</h1>
        <p className="arc-page-sub">{n.contact.intro}</p>
        <div className="arc-field-row">
          <ArcField label={f.labels.contactFirstName} req error={errors.firstName}><input className="arc-input" value={ct.firstName ?? ''} onChange={e => setPart('contact', { firstName: e.target.value })} /></ArcField>
          <ArcField label={f.labels.contactLastName} req error={errors.lastName}><input className="arc-input" value={ct.lastName ?? ''} onChange={e => setPart('contact', { lastName: e.target.value })} /></ArcField>
        </div>
        <ArcField label={f.labels.contactRole} req error={errors.role}><input className="arc-input" value={ct.role ?? ''} onChange={e => setPart('contact', { role: e.target.value })} /></ArcField>
        <div className="arc-field-row">
          <ArcField label={f.labels.contactEmail} req><input className="arc-input" type="email" value={P.draft?.email ?? ''} readOnly /></ArcField>
          <ArcField label={f.labels.contactPhone} req error={errors.phone}>
            <div className="arc-phone-row">
              <CountryCodeField value={ct.phoneCountry || 'Cameroon'} onChange={val => setPart('contact', { phoneCountry: val })} lang={lang} noMatchesText={c.noMatches} />
              <input className="arc-input" type="tel" value={ct.phone ?? ''} onChange={e => setPart('contact', { phone: e.target.value })} />
            </div>
          </ArcField>
        </div>
      </>)}

      {active === 2 && (<>
        <h1 className="arc-page-title">{n.steps.about}</h1>
        <p className="arc-page-sub">{n.about.intro}</p>
        {qs.map(([key, label]) => (
          <div key={key} className="arc-statement-block">
            <SectionHeading>{label} <Req /></SectionHeading>
            <p className="arc-hint" style={{ marginTop: 0 }}>{en ? 'Limit' : 'Limite'}: {NETWORK_LIMITS[key]} {c.words}</p>
            <WordCountTextarea value={b[key] ?? ''} onChange={val => setPart('about', { [key]: val })} maxWords={NETWORK_LIMITS[key]} wordsLabel={c.words} rows={8} error={!!errors[key]} />
            {errors[key] && <p className="arc-field-error">{errors[key]}</p>}
          </div>
        ))}
        <SectionHeading>{n.about.referralHeading}</SectionHeading>
        <p className="arc-body-text">{n.about.referralLabel} <Req /></p>
        <div className="arc-field">
          <MultiSelectDropdown options={NETWORK_REFERRAL} values={b.referrals ?? []} onChange={vals => setPart('about', { referrals: vals })}
            labels={en ? undefined : NETWORK_REFERRAL_LABELS_FR} removeLabel={c.remove} placeholder={en ? 'Select...' : 'Sélectionner...'} noMatchesText={c.noMatches} error={!!errors.referrals}
            belowTrigger={(b.referrals ?? []).includes('Other') ? (<>
              <input className="arc-input" style={{ marginTop: 8 }} placeholder={c.otherSpecify} value={b.referralOther ?? ''} onChange={e => setPart('about', { referralOther: e.target.value })} />
              {errors.referralOther && <p className="arc-field-error">{errors.referralOther}</p>}
            </>) : undefined} />
          {errors.referrals && <p className="arc-field-error">{errors.referrals}</p>}
        </div>
      </>)}

      {active === 3 && (<>
        <h1 className="arc-page-title">{pc.review.heading}</h1>
        <p className="arc-page-sub">{pc.review.intro}</p>
        <ReviewBlock title={n.steps.organization} editLabel={pc.edit} onEdit={() => P.edit(0)}>
          <dl className="arc-rv-list">
            <ReviewRow k={f.labels.orgName} v={v(o.orgName)} />
            <ReviewRow k={f.labels.yearEstablished} v={v(o.yearEstablished)} />
            <ReviewRow k={f.labels.teamSize} v={v(o.teamSize)} />
            <ReviewRow k={f.labels.sector} v={withOther(o.sectors, o.sectorOther, FUND_SECTOR_LABELS_FR)} />
            <ReviewRow k={en ? 'Location' : 'Lieu'} v={[o.city, o.region, o.country && !en ? COUNTRY_LABELS_FR[o.country] ?? o.country : o.country].filter(Boolean).join(', ') || dash} />
            <ReviewRow k={f.labels.legalStatusQuestion} v={o.legalStatus === 'yes' ? c.yes : o.legalStatus === 'no' ? c.no : dash} />
            {o.legalStatus === 'yes' && <ReviewRow k={en ? 'Legal status document' : 'Document de statut juridique'} v={v(legalName)} />}
            <ReviewRow k={f.labels.orgEmail} v={v(o.orgEmail)} />
            <ReviewRow k={f.labels.orgPhone} v={phone(o.orgPhoneCountry, o.orgPhone)} />
            <ReviewRow k={f.labels.website} v={v(o.website)} />
            <ReviewRow k={f.labels.socialMedia} v={(o.socialMedia ?? []).filter(r => r.platform && r.url).map(r => `${r.platform}: ${r.url}`).join('\n') || dash} />
          </dl>
        </ReviewBlock>
        <ReviewBlock title={n.steps.contact} editLabel={pc.edit} onEdit={() => P.edit(1)}>
          <dl className="arc-rv-list">
            <ReviewRow k={en ? 'Name' : 'Nom'} v={v([ct.firstName, ct.lastName].filter(Boolean).join(' '))} />
            <ReviewRow k={f.labels.contactRole} v={v(ct.role)} />
            <ReviewRow k={f.labels.contactEmail} v={v(P.draft?.email)} />
            <ReviewRow k={f.labels.contactPhone} v={phone(ct.phoneCountry, ct.phone)} />
          </dl>
        </ReviewBlock>
        <ReviewBlock title={n.steps.about} editLabel={pc.edit} onEdit={() => P.edit(2)}>
          {qs.map(([key, label]) => (
            <div key={key}>
              <h3 className="arc-rv-sub">{label}</h3>
              <ExpandableText text={b[key]} empty={dash} moreLabel={pc.seeMore} lessLabel={pc.seeLess} />
            </div>
          ))}
          <dl className="arc-rv-list">
            <ReviewRow k={en ? 'How you heard about the network' : 'Comment vous avez connu le réseau'} v={withOther(b.referrals, b.referralOther, NETWORK_REFERRAL_LABELS_FR)} />
          </dl>
        </ReviewBlock>
      </>)}
    </PortalFrame>
  )
}
