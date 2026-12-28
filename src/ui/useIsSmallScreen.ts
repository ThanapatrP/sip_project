import { useSyncExternalStore } from 'react'

/** Everything narrower than Tailwind's `md`, so this and `md:` classes always switch together. */
const query = window.matchMedia('(width < 48rem)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether to use the phone layout: the preview on top, the blocks below it. */
export function useIsSmallScreen(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches)
}
