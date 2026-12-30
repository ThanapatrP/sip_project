import { type ReactNode, useEffect, useState } from 'react'

interface Props {
  /** For screen readers. The visible title is part of the content. */
  label: string
  onClose(): void
  children: ReactNode
}

// A window over its nearest positioned parent, and only over that: the rest of
// the page stays visible and usable. On phones it covers the block list, so the
// preview above shows what every setting does.
//
// Whoever opens it makes what is behind it `inert`, so that taps and the Tab key
// can't reach it.
export function Popup({ label, onClose, children }: Props) {
  // What had focus before, to give it back after closing.
  const [opener] = useState(() => document.activeElement)
  useEffect(
    () => () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    },
    [opener],
  )

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col bg-black/60 p-3"
      // Only the dimmed area itself, not what is inside the window.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        e.preventDefault()
        onClose()
      }}
    >
      <div
        role="dialog"
        aria-label={label}
        className="flex max-h-full min-h-0 flex-col rounded-lg border border-neutral-700 bg-neutral-900 shadow-lg shadow-black"
      >
        {children}
      </div>
    </div>
  )
}

export function CloseButton({ onClick }: { onClick(): void }) {
  return (
    <button
      type="button"
      // Moves the keyboard into the window when it opens.
      autoFocus
      aria-label="Close"
      onClick={onClick}
      className="-mr-2 size-10 shrink-0 rounded-md text-neutral-400 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-400"
    >
      ✕
    </button>
  )
}
