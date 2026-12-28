import { useId, useState } from 'react'

interface Props {
  label: string
  value: number
  min: number
  max: number
  /** 'any' = no steps. */
  step: number | 'any'
  /** '%' shows 0.2 as 20. */
  unit?: '%' | 'px' | '°'
  onChange(value: number): void
}

// A labeled slider with its value, which can also be typed for an exact number.
// React's onChange on a range input fires continuously while dragging, not only on release.
export function Slider({ label, value, min, max, step, unit, onChange }: Props) {
  const id = useId()
  // What is being typed, while it is. It can't go through `value`: on the way to
  // "-20" the text is "-", which isn't a number yet.
  const [draft, setDraft] = useState<string | null>(null)

  const scale = unit === '%' ? 100 : 1
  // As many decimals as the step has, so the number doesn't change width while dragging.
  const stepDecimals = step === 'any' ? 2 : (String(step).split('.')[1]?.length ?? 0)
  const decimals = Math.max(0, stepDecimals - (unit === '%' ? 2 : 0))

  const type = (text: string) => {
    setDraft(text)
    const typed = Number(text) / scale
    if (text === '' || !Number.isFinite(typed)) return
    // Typed numbers can lie between two steps, but whole numbers have to stay whole.
    const next = step === 1 ? Math.round(typed) : typed
    onChange(Math.min(max, Math.max(min, next)))
  }

  return (
    <div className="text-sm">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-neutral-300">
          {label}
        </label>
        <span className="flex shrink-0 items-center text-neutral-400 tabular-nums">
          <input
            type="number"
            aria-label={`${label}, exact value`}
            min={min * scale}
            max={max * scale}
            step={step === 'any' ? 'any' : Number((step * scale).toFixed(decimals))}
            value={draft ?? (value * scale).toFixed(decimals)}
            onChange={(e) => type(e.target.value)}
            // Shows the real value again, e.g. the maximum after typing too much.
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="w-16 [appearance:textfield] rounded bg-transparent px-1 text-right hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-1 focus:outline-neutral-500 [&::-webkit-inner-spin-button]:appearance-none"
          />
          {unit && <span className="w-5 pl-0.5">{unit}</span>}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className="block w-full accent-neutral-300"
      />
    </div>
  )
}
