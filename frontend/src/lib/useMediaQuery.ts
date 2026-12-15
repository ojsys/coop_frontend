import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches, kept current as the window changes. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Phone-sized screens: below Tailwind's md breakpoint. */
export function useIsPhone(): boolean {
  return useMediaQuery('(max-width: 767.98px)')
}
