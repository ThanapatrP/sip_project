import { useSyncExternalStore } from 'react'

/** Makes a hook that says whether a media query matches, also when that changes later. */
function mediaHook(media: string): () => boolean {
  const query = window.matchMedia(media)
  const subscribe = (onChange: () => void) => {
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }
  return () => useSyncExternalStore(subscribe, () => query.matches)
}

/**
 * Whether to use the phone layout: settings open in a window over the block list.
 * The opposite of the `desktop:` classes (index.css), so the two always switch together.
 */
export const useIsSmallScreen = mediaHook('(width < 48rem) or (height < 30rem)')

/** Whether the panel is next to the preview instead of below it: `landscape:` or `desktop:`. */
export const useIsSideBySide = mediaHook('(orientation: landscape) or ((width >= 48rem) and (height >= 30rem))')
