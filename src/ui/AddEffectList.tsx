import { EFFECTS } from '../effects/registry'
import type { AnyEffect } from '../pipeline/effect'

// The effects to choose from after pressing "Add effect". It opens inside the
// panel instead of floating over it, so there is nothing to position and it
// works the same with a mouse, a finger or the keyboard.
export function AddEffectList({ onPick }: { onPick(effect: AnyEffect): void }) {
  return (
    <ul aria-label="Effects to add" className="mb-3 rounded-md border border-neutral-800 bg-neutral-900 p-1">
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
