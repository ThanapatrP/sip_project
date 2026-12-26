// Dev-only view of the Bayer matrix, shown under the dither block's settings.
// Not included in production builds (see ParamsPanel.tsx).

import { bayerThresholds } from '../dither/bayer'

interface Props {
  /** Matrix size: 2, 4 or 8. */
  size: number
  strength: number
}

// One box per matrix cell, in the order the shader reads them: the top-left
// box is the image's top-left pixel, and the grid repeats from there.
//   Top number: the threshold, from the same function that feeds the shader.
//   Bottom number: threshold × strength, what the shader adds to lightness.
// Each box's color is a mid grey (OKLab lightness 0.5) after that nudge, so
// at strength 0 all boxes look the same.
export function BayerGrid({ size, strength }: Props) {
  return (
    <figure className="mt-4">
      <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {bayerThresholds(size).map((threshold, i) => {
          const nudge = threshold * strength
          const lightness = 0.5 + nudge
          return (
            <div
              key={i}
              className={`flex flex-col items-center py-1.5 font-mono tabular-nums ${lightness > 0.58 ? 'text-black' : 'text-white'}`}
              style={{ backgroundColor: `oklab(${lightness} 0 0)` }}
            >
              <span className="text-xs">{signed(threshold)}</span>
              <span className="text-[10px]">{signed(nudge)}</span>
            </div>
          )
        })}
      </div>
      <figcaption className="mt-2 text-xs text-neutral-500">
        Dev only. Top: threshold. Bottom: threshold × strength, added to lightness.
      </figcaption>
    </figure>
  )
}

/** Three decimals with an explicit sign, so numbers line up; plain 0 has none. */
function signed(n: number): string {
  const text = Math.abs(n).toFixed(3)
  if (Number(text) === 0) return text
  return (n < 0 ? '−' : '+') + text
}
