import { rgbToHex } from '../color/rgb'
import type { PaletteUse } from '../pipeline/frame'

// The colors a block really used, which its settings alone don't tell.
export function PaletteRow({ palette: { colors, isReused } }: { palette: PaletteUse }) {
  return (
    <div className="text-sm">
      <ul className="flex flex-wrap gap-1" aria-label="The palette in use">
        {colors.map((color, i) => (
          <li
            key={i}
            title={rgbToHex(color)}
            className="size-5 rounded-sm border border-white/15"
            style={{ backgroundColor: rgbToHex(color) }}
          />
        ))}
      </ul>
      {isReused && <p className="mt-1 text-neutral-500">Locked by an earlier block, so Colors does nothing here.</p>}
    </div>
  )
}
