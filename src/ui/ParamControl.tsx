import type { Gradient } from '../color/gradient'
import type { Palette } from '../color/palettes'
import { hexToRgb, type RGB, rgbToHex } from '../color/rgb'
import type { ImagePoint } from '../pipeline/frame'
import type { Param, ParamValue } from '../pipeline/params'
import { GradientControl } from './GradientControl'
import { PaletteControl } from './PaletteControl'
import { PointsControl } from './PointsControl'
import { Slider } from './Slider'

interface Props {
  param: Param
  /** Has the type that belongs to `param`; TypeScript can't see that for a schema it doesn't know. */
  value: ParamValue<Param>
  onChange(value: ParamValue<Param>): void
}

// The control for one setting, chosen by the param's type (context.md →
// Effect params). This is why a new effect needs no UI code.
export function ParamControl({ param, value, onChange }: Props) {
  switch (param.type) {
    case 'float':
    case 'int':
      return (
        <Slider
          label={param.label}
          value={value as number}
          min={param.min}
          max={param.max}
          step={param.step ?? (param.type === 'int' ? 1 : 'any')}
          unit={param.unit}
          onChange={onChange}
        />
      )

    case 'bool':
      return (
        <label className={ROW}>
          {param.label}
          <input
            type="checkbox"
            checked={value as boolean}
            onChange={(e) => onChange(e.target.checked)}
            className="size-4 rounded-sm accent-neutral-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
          />
        </label>
      )

    case 'color':
      return (
        <label className={ROW}>
          {param.label}
          <input
            type="color"
            value={rgbToHex(value as RGB)}
            onChange={(e) => onChange(hexToRgb(e.target.value))}
            className="h-7 w-12 cursor-pointer rounded border border-neutral-700 bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
          />
        </label>
      )

    case 'select':
      return (
        <label className={ROW}>
          {param.label}
          {/* The DOM turns every option value into text, which would make the
              number 4 come back as "4". So the options go in by position. */}
          <select
            value={param.options.indexOf(value as string | number)}
            onChange={(e) => onChange(param.options[Number(e.target.value)])}
            className="rounded-md bg-neutral-800 px-2 py-1 text-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-400"
          >
            {param.options.map((option, i) => (
              <option key={option} value={i}>
                {param.optionLabels?.[option] ?? option}
              </option>
            ))}
          </select>
        </label>
      )

    case 'palette':
      return <PaletteControl label={param.label} value={value as Palette} onChange={onChange} />

    case 'gradient':
      return <GradientControl label={param.label} value={value as Gradient} onChange={onChange} />

    case 'points':
      return <PointsControl label={param.label} value={value as readonly ImagePoint[]} onChange={onChange} />
  }
}

const ROW = 'flex items-center justify-between gap-2 text-sm text-neutral-300'
