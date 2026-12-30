import { useId, useRef, useState } from 'react'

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
  // Remembered on focus so Escape can revert an in-progress typed edit.
  const beforeTyping = useRef<number | null>(null)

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
            onFocus={() => (beforeTyping.current = value)}
            onChange={(e) => type(e.target.value)}
            // Shows the real value again, e.g. the maximum after typing too much.
            onBlur={() => {
              setDraft(null)
              beforeTyping.current = null
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              } else if (e.key === 'Escape' && draft !== null) {
                e.preventDefault()
                e.stopPropagation()
                if (beforeTyping.current !== null && beforeTyping.current !== value) onChange(beforeTyping.current)
                setDraft(null)
                beforeTyping.current = null
                e.currentTarget.blur()
              }
            }}
            className="w-16 [appearance:textfield] rounded bg-transparent px-1 text-right hover:bg-neutral-800 focus:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-neutral-400 [&::-webkit-inner-spin-button]:appearance-none"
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
        className="block w-full rounded accent-neutral-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
      />
    </div>
  )
}
