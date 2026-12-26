import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Shown at the right end of the title row, e.g. a button. */
  action?: ReactNode
  children: ReactNode
}

// One titled section of the side panel. Each section fills its share of the
// height and scrolls on its own, so a long block list never pushes the
// params off screen.
export function PanelSection({ title, action, children }: Props) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-2">
        <h2 className="text-xs font-medium tracking-wide text-neutral-400 uppercase">{title}</h2>
        {action}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  )
}
