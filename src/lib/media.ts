import { useSyncExternalStore } from 'react'

/** True while the media query matches (e.g. useMedia('(max-width: 767px)')). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Phones and small tablets in portrait: tables turn into cards below this width. */
export const useIsPhone = () => useMedia('(max-width: 767px)')
