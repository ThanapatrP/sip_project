import type { ReactNode } from 'react'

// One titled section of the side panel. Each section fills its share of the
// height and scrolls on its own, so a long block list never pushes the
// params off screen.
export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <h2 className="px-4 pt-3 pb-2 text-xs font-medium tracking-wide text-neutral-400 uppercase">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  )
}
