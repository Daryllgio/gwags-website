'use client'
import { useEffect } from 'react'
import { langSwitch } from '@/lib/useLang'

/* An application is resumed only through a deliberate visit. The server session
   cookie outlives the page (it has to, so a reload or a language switch does not
   sign the applicant out), so each tab also remembers whether the applicant
   verified during THIS visit. Opening the application with no such mark
   (a new tab, or arriving again after leaving the page) discards the session
   and shows the sign-in step. The mark is dropped when the page is left by
   navigation; a reload or a language switch keeps it. */
const key = (program: string) => `gwags-apply-${program}`
let mounted = 0

export function hasActiveVisit(program: string): boolean {
  try { return sessionStorage.getItem(key(program)) === '1' } catch { return true } // storage blocked: do not lock people out
}

export function markActiveVisit(program: string) {
  try { sessionStorage.setItem(key(program), '1') } catch { /* ignore */ }
}

/** Drops the mark when the page is left. Deferred a tick so React's dev-mode
 *  remount, and the remount a language switch causes, do not clear it. */
export function useEndVisitOnLeave(program: string) {
  useEffect(() => {
    mounted++
    return () => {
      mounted--
      setTimeout(() => {
        if (mounted > 0 || Date.now() - langSwitch.at < 5000) return
        try { sessionStorage.removeItem(key(program)) } catch { /* ignore */ }
      }, 0)
    }
  }, [program])
}
