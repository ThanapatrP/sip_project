import type { ReactNode } from 'react'

interface ErrorMessageProps {
  /** Shows a ✕. Left out for a problem that is still there, so closing the message would hide it. */
  onClose?(): void
  children: ReactNode
}

/** Something went wrong. Every error in the app looks like this. */
export function ErrorMessage({ onClose, children }: ErrorMessageProps) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200">
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {onClose && (
        <button
          type="button"
          aria-label="Close message"
          onClick={onClose}
          // The negative margins give it a bigger area to hit without making the message taller.
          className="-my-1.5 -mr-2 size-8 shrink-0 rounded-md text-red-300 hover:text-red-100 focus-visible:outline-2 focus-visible:outline-red-300"
        >
          ✕
        </button>
      )}
    </div>
  )
}

/**
 * Says what the app is busy with. It is on the page right away but only becomes
 * visible after 0.3 s (index.css → appear-late): most work is done before that,
 * and a message that flashes by is worse than none.
 */
export function BusyMessage({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="animate-appear-late rounded-full bg-neutral-950/90 px-4 py-2 text-sm text-neutral-200 shadow-lg shadow-black/50"
    >
      {children}
    </p>
  )
}
