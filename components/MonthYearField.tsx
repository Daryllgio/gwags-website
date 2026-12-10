'use client'
import { useState, useRef, useEffect } from 'react'
import type { Lang } from '@/lib/translations'

const MONTH_ABBR: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['Janv', 'F\u00e9vr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Ao\u00fbt', 'Sept', 'Oct', 'Nov', 'D\u00e9c'],
}

interface MonthYearFieldProps {
  value: string
  onChange: (v: string) => void
  lang: Lang
  error?: boolean
  placeholder?: string
  /** "YYYY-MM" - months before this are disabled */
  minValue?: string
}

function displayValue(value: string): string {
  if (!value) return ''
  const parts = value.split('-')
  if (parts.length !== 2) return ''
  const y = parseInt(parts[0], 10)
  const m = parseInt(parts[1], 10)
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return ''
  return `${String(m).padStart(2, '0')} / ${y}`
}

export default function MonthYearField({ value, onChange, lang, error, placeholder, minValue }: MonthYearFieldProps) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'months' | 'years'>('months')
  const [viewYear, setViewYear] = useState(() => {
    if (value && /^\d{4}-\d{2}$/.test(value)) return parseInt(value.split('-')[0], 10)
    return new Date().getFullYear()
  })
  const [yearPage, setYearPage] = useState(() => {
    const y = value && /^\d{4}-\d{2}$/.test(value) ? parseInt(value.split('-')[0], 10) : new Date().getFullYear()
    return Math.floor(y / 12) * 12
  })
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setView('months') }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const selectedMonth = value && /^\d{4}-\d{2}$/.test(value) ? parseInt(value.split('-')[1], 10) - 1 : -1
  const selectedYear = value && /^\d{4}-\d{2}$/.test(value) ? parseInt(value.split('-')[0], 10) : -1

  function pickMonth(monthIdx: number) {
    const m = String(monthIdx + 1).padStart(2, '0')
    onChange(`${viewYear}-${m}`)
    setOpen(false)
    setView('months')
  }

  function pickYear(y: number) {
    setViewYear(y)
    setView('months')
  }

  const years = Array.from({ length: 12 }, (_, i) => yearPage + i)

  function isMonthDisabled(monthIdx: number, year: number): boolean {
    if (!minValue || !/^\d{4}-\d{2}$/.test(minValue)) return false
    const minY = parseInt(minValue.split('-')[0], 10)
    const minM = parseInt(minValue.split('-')[1], 10) - 1
    if (year < minY) return true
    if (year === minY && monthIdx < minM) return true
    return false
  }

  function isYearDisabled(y: number): boolean {
    if (!minValue || !/^\d{4}-\d{2}$/.test(minValue)) return false
    const minY = parseInt(minValue.split('-')[0], 10)
    return y < minY
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        className="arc-input"
        onClick={() => { setOpen(!open); setView('months') }}
        style={{
          textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          color: displayValue(value) ? '#0A1128' : '#999',
          borderColor: error ? '#c0392b' : undefined,
        }}
      >
        <span>{displayValue(value) || placeholder || (lang === 'fr' ? 'MM / AAAA' : 'MM / YYYY')}</span>
        <svg width="12" height="8" viewBox="0 0 12 8" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M1 1l5 5 5-5" stroke="#0A1128" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="myf-dropdown">
          {view === 'months' ? (<>
            <div className="myf-year-row">
              <button type="button" className="myf-arrow" onClick={() => setViewYear(viewYear - 1)}>&lsaquo;</button>
              <button type="button" className="myf-year-btn" onClick={() => { setYearPage(Math.floor(viewYear / 12) * 12); setView('years') }}>{viewYear}</button>
              <button type="button" className="myf-arrow" onClick={() => setViewYear(viewYear + 1)}>&rsaquo;</button>
            </div>
            <div className="myf-grid">
              {MONTH_ABBR[lang].map((name, i) => (
                <button
                  type="button"
                  key={i}
                  className={`myf-month ${i === selectedMonth && viewYear === selectedYear ? 'myf-month-active' : ''} ${isMonthDisabled(i, viewYear) ? 'myf-month-disabled' : ''}`}
                  disabled={isMonthDisabled(i, viewYear)}
                  onClick={() => pickMonth(i)}
                >
                  {name}
                </button>
              ))}
            </div>
          </>) : (<>
            <div className="myf-year-row">
              <button type="button" className="myf-arrow" onClick={() => setYearPage(yearPage - 12)}>&lsaquo;</button>
              <span className="myf-year-label">{yearPage} &ndash; {yearPage + 11}</span>
              <button type="button" className="myf-arrow" onClick={() => setYearPage(yearPage + 12)}>&rsaquo;</button>
            </div>
            <div className="myf-grid">
              {years.map(y => (
                <button
                  type="button"
                  key={y}
                  className={`myf-month ${y === selectedYear ? 'myf-month-active' : ''} ${isYearDisabled(y) ? 'myf-month-disabled' : ''}`}
                  disabled={isYearDisabled(y)}
                  onClick={() => pickYear(y)}
                >
                  {y}
                </button>
              ))}
            </div>
          </>)}
        </div>
      )}
    </div>
  )
}
