'use client'
import { useEffect, type RefObject } from 'react'

/* When a dropdown list that sits in the page flow opens (it pushes the content
   below it down instead of floating over it), scroll smoothly to the very
   bottom of the page, so the whole list and the buttons under it are in view.
   Floating lists are left alone. Closing needs nothing: the page shrinks back
   and the browser keeps the scroll position within bounds. */
function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement
}

export function useRevealMenu(menuRef: RefObject<HTMLElement>, open: boolean) {
  useEffect(() => {
    if (!open) return
    const menu = menuRef.current
    if (!menu || getComputedStyle(menu).position !== 'static') return
    // Wait one frame so the page has grown by the list's height first.
    const id = requestAnimationFrame(() => {
      const box = scrollParent(menu)
      box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(id)
  }, [open, menuRef])
}
