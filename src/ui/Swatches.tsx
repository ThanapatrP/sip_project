import type { Palette } from '../color/palettes'
import { rgbToHex } from '../color/rgb'

interface Props {
  colors: Palette
  /** For screen readers. */
  label: string
}

export function Swatches({ colors, label }: Props) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label={label}>
      {colors.map((color, i) => (
        <li
          key={i}
          title={rgbToHex(color)}
          className="size-5 rounded-sm border border-white/15"
          style={{ backgroundColor: rgbToHex(color) }}
        />
      ))}
    </ul>
  )
}
