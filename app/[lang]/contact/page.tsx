'use client'
import { useState } from 'react'
import { useLang } from '@/lib/useLang'
import { t } from '@/lib/translations'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import SearchableDropdown from '@/components/SearchableDropdown'
import RegionStateField from '@/components/RegionStateField'
import CountryCodeField from '@/components/CountryCodeField'
import { COUNTRIES, COUNTRY_LABELS_FR } from '@/lib/countries'
import { getDialCode } from '@/lib/locations'

const NAVY = '#0A1128'
const MAX_MSG = 500

export default function ContactPage() {
  const [lang, toggleLang] = useLang()
  const p = t[lang].contactPage
  const c = t[lang].common

  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phoneCountry: 'Cameroon', phone: '',
    country: '', region: '', city: '', message: '', website: '',
  })
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [emailError, setEmailError] = useState(false)
  const [countryError, setCountryError] = useState(false)
  const [regionError, setRegionError] = useState(false)

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    let hasError = false
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{3,}$/.test(form.email.trim())) {
      setEmailError(true)
      hasError = true
    } else {
      setEmailError(false)
    }
    if (!form.country) {
      setCountryError(true)
      hasError = true
    } else {
      setCountryError(false)
    }
    if (!form.region) {
      setRegionError(true)
      hasError = true
    } else {
      setRegionError(false)
    }
    if (hasError) return
    setStatus('loading')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          phone: form.phone ? `${getDialCode(form.phoneCountry)} ${form.phone}`.trim() : '',
          lang,
        }),
      })
      if (!res.ok) throw new Error()
      setStatus('success')
      setForm({ firstName: '', lastName: '', email: '', phoneCountry: 'Cameroon', phone: '', country: '', region: '', city: '', message: '', website: '' })
    } catch {
      setStatus('error')
    }
  }

  return (
    <main style={{ background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <Nav lang={lang} onToggleLang={toggleLang} />

      <div className="form-page-container" style={{ maxWidth: '820px', margin: '0 auto', padding: '80px 28px' }}>
        <h1 className="form-page-h1" style={{ color: NAVY, fontSize: '36px', fontWeight: 400, fontFamily: 'Georgia, serif', lineHeight: 1.2, marginBottom: '48px' }}>
          {p.heading}
        </h1>

        {status === 'success' ? (
          <div className="form-success-banner" style={{ padding: '32px', background: '#f0f7f0', borderRadius: '8px', color: '#2d7a2d', fontSize: '17px', textAlign: 'center' }}>
            {p.success}
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={form.website}
              onChange={set('website')}
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />

            {/* First + Last name row */}
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-field">
                <label className="form-label">{p.labels.firstName} <span>*</span></label>
                <input required className="form-input" type="text" value={form.firstName} onChange={set('firstName')} />
              </div>
              <div className="form-field">
                <label className="form-label">{p.labels.lastName} <span>*</span></label>
                <input required className="form-input" type="text" value={form.lastName} onChange={set('lastName')} />
              </div>
            </div>

            {/* Email + Phone row */}
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-field">
                <label className="form-label">{p.labels.email} <span>*</span></label>
                <input
                  required
                  className="form-input"
                  type="email"
                  value={form.email}
                  onChange={e => { set('email')(e); setEmailError(false) }}
                  style={emailError ? { borderColor: '#c0392b' } : undefined}
                />
                {emailError && <p className="form-field-error" style={{ color: '#c0392b', fontSize: '13px', margin: '4px 0 0' }}>{p.emailInvalid}</p>}
              </div>
              <div className="form-field">
                <label className="form-label">{p.labels.phone}</label>
                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '8px' }}>
                  <CountryCodeField
                    value={form.phoneCountry}
                    onChange={v => setForm(prev => ({ ...prev, phoneCountry: v }))}
                    lang={lang}
                    noMatchesText={c.noMatches}
                  />
                  <input className="form-input" type="tel" placeholder={p.phonePlaceholder} value={form.phone} onChange={set('phone')} />
                </div>
              </div>
            </div>

            {/* Country + Region */}
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-field">
                <label className="form-label">{p.labels.country} <span>*</span></label>
                <SearchableDropdown
                  options={COUNTRIES}
                  value={form.country}
                  onChange={v => { setForm(prev => ({ ...prev, country: v, region: '', city: '' })); setCountryError(false) }}
                  error={countryError}
                  labels={lang === 'fr' ? COUNTRY_LABELS_FR : undefined}
                  placeholder={c.searchPlaceholder}
                  noMatchesText={c.noMatches}
                />
                {countryError && <p className="form-field-error" style={{ color: '#c0392b', fontSize: '13px', margin: '4px 0 0' }}>{p.countryRequired}</p>}
              </div>
              <div className="form-field">
                <label className="form-label">{p.labels.region} <span>*</span></label>
                <RegionStateField
                  country={form.country}
                  value={form.region}
                  onChange={v => { setForm(prev => ({ ...prev, region: v })); setRegionError(false) }}
                  error={regionError}
                  searchPlaceholder={c.searchPlaceholder}
                  noMatchesText={c.noMatches}
                  textPlaceholder={p.regionTextPlaceholder}
                  disabledPlaceholder={c.selectCountryFirst}
                />
              </div>
            </div>

            {/* City */}
            <div className="form-field">
              <label className="form-label">{p.labels.city} <span>*</span></label>
              <input
                required
                className="form-input"
                type="text"
                value={form.city}
                onChange={set('city')}
                disabled={!form.country || !form.region}
                placeholder={!form.country ? c.selectCountryFirst : (!form.region ? c.selectRegionFirst : undefined)}
              />
            </div>

            {/* Message */}
            <div className="form-field">
              <label className="form-label">{p.labels.message} <span>*</span></label>
              <textarea
                required
                className="form-input form-textarea"
                placeholder={p.messagePlaceholder}
                value={form.message}
                onChange={e => {
                  if (e.target.value.length <= MAX_MSG) set('message')(e)
                }}
                rows={6}
              />
              <p className="form-char-count">{form.message.length}/{MAX_MSG}</p>
            </div>

            {status === 'error' && (
              <p className="form-error-msg" style={{ color: '#c0392b', fontSize: '15px', margin: 0 }}>{p.error}</p>
            )}

            <button
              type="submit"
              disabled={status === 'loading'}
              className="form-submit-btn"
            >
              {status === 'loading' ? '...' : p.submit}
            </button>
          </form>
        )}
      </div>

      <Footer lang={lang} />
    </main>
  )
}
