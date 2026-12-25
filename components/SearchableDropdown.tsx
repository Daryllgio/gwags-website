'use client'
import { useState, useRef, useEffect, useId, useMemo } from 'react'
import { useLang } from '@/lib/useLang'
import { searchOptions } from '@/lib/search'
import { useRevealMenu } from '@/lib/useRevealMenu'

interface SearchableDropdownProps {
  options: string[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  error?: boolean
  id?: string
  /** Optional map of option value -> localized display label. The value passed to onChange is always the raw option string. */
  labels?: Record<string, string>
  noMatchesText?: string
  /** false renders a plain click-to-select list with no typing/filtering —
   * for short, fixed option sets (year of study, yes/no, referral,
   * platform...). Defaults to true, preserving the original type-to-filter
   * behavior used by long lists like Country/Region. */
  searchable?: boolean
  /** When true, the field cannot be opened, focused, or typed into — shows
   * `placeholder` and nothing else. Used for Region/State before a Country
   * is chosen. */
  disabled?: boolean
  /** Conditional content (e.g. an Other "please specify" input) rendered
   * in-flow between the trigger and the options panel, inside this
   * component's own positioning context. This is what keeps it visible
   * above the panel instead of underneath it — the panel is absolutely
   * positioned at `top: 100%` of this wrapper, so inserting in-flow content
   * here grows the wrapper and pushes the panel down below it, rather than
   * the panel overlapping content a parent would otherwise render after the
   * whole component closes. */
  belowTrigger?: React.ReactNode
}

export default function SearchableDropdown({
  options, value, onChange, placeholder: placeholderProp, error = false, id, labels,
  noMatchesText: noMatchesProp, searchable = true, disabled = false, belowTrigger,
}: SearchableDropdownProps) {
  // Defaults follow the page language when a page doesn't pass its own text.
  const [lang] = useLang()
  const placeholder = placeholderProp ?? (lang === 'fr' ? 'Rechercher…' : 'Search…')
  const noMatchesText = noMatchesProp ?? (lang === 'fr' ? 'Aucun résultat' : 'No matches')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useRevealMenu(menuRef, open)
  const listboxId = useId()
  const labelOf = (opt: string) => labels?.[opt] ?? opt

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

  // Searchable dropdowns are a real text field at all times, so tapping them
  // focuses it within the tap itself. iPhones and iPads only open the
  // keyboard for focus that happens during the tap, which is why the old
  // swap-to-an-input-then-focus approach left mobile users unable to type.
  const openDropdown = () => {
    if (disabled) return
    setQuery('')
    setOpen(true)
  }

  const closeDropdown = () => {
    setOpen(false)
    setQuery('')
  }

  const toggleDropdown = () => {
    if (disabled) return
    if (open) closeDropdown()
    else openDropdown()
  }

  // Searchable lists (countries, regions) are shown in alphabetical order of
  // the names the reader sees, so the French list is in French order too.
  // Short fixed lists keep the order they were given in.
  const ordered = useMemo(
    () => (searchable && labels
      ? [...options].sort((a, b) => (labels[a] ?? a).localeCompare(labels[b] ?? b, lang, { sensitivity: 'base' }))
      : options),
    [options, labels, searchable, lang],
  )
  const filtered = searchable ? searchOptions(ordered, query, labelOf) : options

  useEffect(() => { setHighlight(0) }, [query, open])

  const handleSelect = (opt: string) => {
    onChange(opt)
    closeDropdown()
    // Drop focus so the phone keyboard closes once a choice is made.
    inputRef.current?.blur()
  }

  // Used by the trigger element — a <div> when closed, or always (never
  // becomes an <input>) in non-searchable mode.
  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      toggleDropdown()
    } else if (e.key === 'Escape') {
      closeDropdown()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) { openDropdown(); return }
      setHighlight(h => Math.min(h + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (open) setHighlight(h => Math.max(h - 1, 0))
    }
  }

  // Used by the searchable <input>.
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) { openDropdown(); return }
      setHighlight(h => Math.min(h + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight(h => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[highlight]) handleSelect(filtered[highlight])
    } else if (e.key === 'Escape') {
      closeDropdown()
    }
  }

  const showInput = searchable && !disabled

  return (
    <div ref={ref} className="sdd-wrap">
      {/* Anchor: the menu is positioned against the trigger only, so a
          conditional field rendered below (belowTrigger) never pushes it down;
          the open menu overlays that field instead. */}
      <div className="sdd-anchor">
      {showInput ? (
        <input
          id={id}
          ref={inputRef}
          type="text"
          className="form-input sdd-input"
          style={error ? { borderColor: '#c0392b' } : undefined}
          // Closed: shows the chosen option. Open: an empty search box, with
          // the chosen option as its hint.
          value={open ? query : (value ? labelOf(value) : '')}
          onChange={e => { setQuery(e.target.value); if (!open) setOpen(true) }}
          onKeyDown={handleInputKeyDown}
          onFocus={() => { if (!open) openDropdown() }}
          onClick={() => { if (!open) openDropdown() }}
          placeholder={open && value ? labelOf(value) : placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
        />
      ) : (
        <div
          id={id}
          className={`form-input sdd-input sdd-display${disabled ? ' sdd-input-disabled' : ''}`}
          style={error ? { borderColor: '#c0392b' } : undefined}
          onClick={disabled ? undefined : toggleDropdown}
          tabIndex={disabled ? -1 : 0}
          role="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-disabled={disabled || undefined}
          onKeyDown={disabled ? undefined : handleTriggerKeyDown}
        >
          {value ? labelOf(value) : <span className="sdd-placeholder">{placeholder}</span>}
        </div>
      )}
      <div ref={menuRef} id={listboxId} className={`sdd-menu${open ? ' sdd-menu-open' : ''}`} role="listbox">
        {filtered.length === 0 ? (
          <div className="sdd-empty">{noMatchesText}</div>
        ) : (
          filtered.map((opt, i) => (
            <div
              key={opt}
              role="option"
              aria-selected={opt === value}
              className={`sdd-option${opt === value ? ' sdd-option-selected' : ''}${i === highlight ? ' sdd-option-highlight' : ''}`}
              onMouseDown={e => { e.preventDefault(); handleSelect(opt) }}
              onMouseEnter={() => setHighlight(i)}
            >
              {labelOf(opt)}
            </div>
          ))
        )}
      </div>
      </div>
      {belowTrigger}
    </div>
  )
}
