import { useSyncExternalStore } from 'react'

/** The opposite of the `desktop:` classes (index.css), so the two always switch together. */
const query = window.matchMedia('(width < 48rem) or (height < 30rem)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether to use the phone layout: the preview on one half, the blocks on the other. */
export function useIsSmallScreen(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches)
}
