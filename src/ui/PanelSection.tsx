import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Shown right after the title. */
  besideTitle?: ReactNode
  /** Shown at the right end of the title row, e.g. a button. */
  action?: ReactNode
  /** Puts a wide action on its own row if needed. Otherwise a long title is cut off. */
  wrap?: boolean
  children: ReactNode
}

// One titled section of the side panel. Each section fills its share of the
// height and scrolls on its own, so a long block list never pushes the
// params off screen.
export function PanelSection({ title, besideTitle, action, wrap = false, children }: Props) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className={`flex min-h-12 items-center justify-between gap-2 px-4 py-2 ${wrap ? 'flex-wrap' : ''}`}>
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-medium tracking-wide text-neutral-400 uppercase">{title}</h2>
          {besideTitle}
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  )
}
