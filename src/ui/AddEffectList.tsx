import type { KeyboardEvent } from 'react'
import { EFFECTS } from '../effects/registry'
import type { AnyEffect } from '../pipeline/effect'

// The effects to choose from after pressing "Add effect": in a dropdown under the
// buttons (PipelinePanel.tsx), or in a window on phones (App.tsx).
export function AddEffectList({ onPick }: { onPick(effect: AnyEffect): void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    if (current < 0) return

    let next: number
    if (e.key === 'ArrowDown') next = (current + 1) % items.length
    else if (e.key === 'ArrowUp') next = (current - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    else return

    e.preventDefault()
    items[next].focus()
  }

  return (
    <ul
      aria-label="Effects to add"
      onKeyDown={onKeyDown}
      className="min-h-0 overflow-y-auto rounded-md border border-neutral-700 bg-neutral-900 p-1"
    >
      {EFFECTS.map((effect) => (
        <li key={effect.id}>
          <button
            type="button"
            onClick={() => onPick(effect)}
            className="w-full truncate rounded px-2 py-1.5 text-left text-sm text-neutral-200 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-neutral-400"
          >
            {effect.name}
          </button>
        </li>
      ))}
    </ul>
  )
}
