interface Props {
  label: string
  value: number
  min: number
  max: number
  /** 'any' = no steps. */
  step: number | 'any'
  onChange(value: number): void
}

// A labeled slider with its current value. React's onChange on a range input
// fires continuously while dragging, not only on release.
export function Slider({ label, value, min, max, step, onChange }: Props) {
  // As many decimals as the step has, so the number doesn't change width while dragging.
  const decimals = step === 'any' ? 2 : (String(step).split('.')[1]?.length ?? 0)

  return (
    <label className="block text-sm">
      <span className="mb-1 flex justify-between">
        <span className="text-neutral-300">{label}</span>
        <span className="text-neutral-400 tabular-nums">{value.toFixed(decimals)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className="w-full accent-neutral-300"
      />
    </label>
  )
}
