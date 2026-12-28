import type { PaletteUse } from '../pipeline/frame'
import { Swatches } from './Swatches'

// The colors a block really used, which its settings alone don't tell.
export function PaletteRow({ palette: { colors, isReused } }: { palette: PaletteUse }) {
  return (
    <div className="text-sm">
      <Swatches colors={colors} label="Colors in use" />
      {isReused && (
        <p className="mt-1 text-neutral-500">Locked by an earlier block, so Colors to extract does nothing here.</p>
      )}
    </div>
  )
}
