import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Shown right after the title. */
  besideTitle?: ReactNode
  /** Shown at the right end of the title row, e.g. a button. */
  action?: ReactNode
  /** Puts a wide action on its own row if needed. Otherwise a long title is cut off. */
  wrap?: boolean
  /** Hangs under the title row, on top of everything below it. Stays in place when the section scrolls. */
  dropdown?: ReactNode
  children: ReactNode
}

/**
 * Ends the dropdown 16 px above the bottom of the window; what doesn't fit
 * scrolls. Measured, because the buttons above it take more rows in a narrow panel.
 */
function keepInWindow(dropdown: HTMLElement | null) {
  if (dropdown) dropdown.style.maxHeight = `calc(100dvh - ${dropdown.getBoundingClientRect().top + 16}px)`
}

// One titled section of the side panel. Each section fills its share of the
// height and scrolls on its own, so a long block list never pushes the
// params off screen.
export function PanelSection({ title, besideTitle, action, wrap = false, dropdown, children }: Props) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className={`flex min-h-12 items-center justify-between gap-2 px-4 py-2 ${wrap ? 'flex-wrap' : ''}`}>
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-medium tracking-wide text-neutral-400 uppercase">{title}</h2>
          {besideTitle}
        </div>
        {action}
      </div>
      {dropdown && (
        // Takes no room itself, so it covers what is below, also the next section.
        <div className="relative z-20">
          <div ref={keepInWindow} className="absolute inset-x-4 top-0 flex flex-col rounded-md shadow-lg shadow-black">
            {dropdown}
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-0.5 pb-4">{children}</div>
    </section>
  )
}
