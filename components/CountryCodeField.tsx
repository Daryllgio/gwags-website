'use client'
import { useState, useRef, useEffect, useId, useMemo } from 'react'
import { COUNTRIES, COUNTRY_LABELS_FR } from '@/lib/countries'
import { getDialCode } from '@/lib/locations'
import { Lang } from '@/lib/translations'
import { searchOptions } from '@/lib/search'

interface CountryCodeFieldProps {
  /** Country name (canonical English value from COUNTRIES), or '' if unset. */
  value: string
  onChange: (countryName: string) => void
  lang: Lang
  error?: boolean
  id?: string
  placeholder?: string
  noMatchesText?: string
}

/** Searchable by country name; the closed field and the submitted value are
 * just the dial code (e.g. '+237') — the open list shows "Country (+code)"
 * so searching by name is still possible. */
export default function CountryCodeField({ value, onChange, lang, error, id, placeholder = '+', noMatchesText: noMatchesProp }: CountryCodeFieldProps) {
  const noMatchesText = noMatchesProp ?? (lang === 'fr' ? 'Aucun résultat' : 'No matches')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  // The initial value is a default we pre-fill, not something the user
  // actually chose — it reads as placeholder-colored text until they
  // actively pick an option, so it doesn't look like a confirmed selection.
  const [touched, setTouched] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()

  const nameOf = (countryName: string) => (lang === 'fr' ? COUNTRY_LABELS_FR[countryName] ?? countryName : countryName)
  // Alphabetical by the name the reader sees (French order on French pages).
  const countries = useMemo(
    () => (lang === 'fr' ? [...COUNTRIES].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr', { sensitivity: 'base' })) : COUNTRIES),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  )

  useEffect(() => {
    function handleClick(e: MouseEvent | TouchEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('touchstart', handleClick)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('touchstart', handleClick)
    }
  }, [])

  // The field is a real text input at all times, so tapping it focuses it
  // within the tap and phones/tablets open the keyboard for searching.
  const openDropdown = () => {
    setQuery('')
    setOpen(true)
  }

  const closeDropdown = () => {
    setOpen(false)
    setQuery('')
  }

  // Typing a number ("237" or "+237") searches dial codes; typing letters
  // searches country names the same way as every other dropdown.
  const digits = query.trim().replace(/^\+/, '')
  const filtered = /^\d+$/.test(digits)
    ? countries.filter(c => getDialCode(c).replace(/^\+/, '').startsWith(digits))
    : searchOptions(countries, query, nameOf)

  useEffect(() => { setHighlight(0) }, [query, open])

  const handleSelect = (countryName: string) => {
    onChange(countryName)
    setTouched(true)
    closeDropdown()
    inputRef.current?.blur()
  }

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) { openDropdown(); return }; setHighlight(h => Math.min(h + 1, filtered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(h => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (filtered[highlight]) handleSelect(filtered[highlight]) }
    else if (e.key === 'Escape') closeDropdown()
  }

  return (
    <div ref={ref} className="sdd-wrap ccf-wrap">
      <input
        id={id}
        ref={inputRef}
        type="text"
        className="form-input sdd-input ccf-input"
        style={error ? { borderColor: '#c0392b' } : undefined}
        // Closed: the chosen dial code (shown as a grey hint until the person
        // picks one themselves). Open: an empty search box.
        value={open ? query : (value && touched ? getDialCode(value) : '')}
        onChange={e => { setQuery(e.target.value); if (!open) setOpen(true) }}
        onKeyDown={handleInputKeyDown}
        onFocus={() => { if (!open) openDropdown() }}
        onClick={() => { if (!open) openDropdown() }}
        placeholder={value ? getDialCode(value) : placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
      />
      <div id={listboxId} className={`sdd-menu ccf-menu${open ? ' sdd-menu-open' : ''}`} role="listbox">
        {filtered.length === 0 ? (
          <div className="sdd-empty">{noMatchesText}</div>
        ) : (
          filtered.map((c, i) => (
            <div
              key={c}
              role="option"
              aria-selected={c === value}
              className={`sdd-option${c === value ? ' sdd-option-selected' : ''}${i === highlight ? ' sdd-option-highlight' : ''}`}
              onMouseDown={e => { e.preventDefault(); handleSelect(c) }}
              onMouseEnter={() => setHighlight(i)}
            >
              {nameOf(c)} ({getDialCode(c)})
            </div>
          ))
        )}
      </div>
    </div>
  )
}
