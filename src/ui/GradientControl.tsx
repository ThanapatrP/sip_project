import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  colorAt,
  type Gradient,
  type GradientStop,
  gradientToCss,
  insertStop,
  MAX_STOPS,
  MIN_STOPS,
  nextStopAt,
} from '../color/gradient'
import { hexToRgb, rgbToHex } from '../color/rgb'
import { usePipeline } from '../pipeline/store'
import { Button } from './Button'

interface Props {
  label: string
  value: Gradient
  onChange(value: Gradient): void
}

/** How close to a handle a press still takes it, in pixels. Further away adds a color. */
const REACH = 14

interface Drag {
  /** The gradient without the stop being dragged. */
  others: Gradient
  stop: GradientStop
  /** From the pointer to the stop, so that it doesn't jump when pressed off its middle. */
  offset: number
}

const toPlace = (at: number) => Math.round(Math.min(1, Math.max(0, at)) * 100) / 100

// A bar with the gradient and a handle for each color. The stops are always
// sorted, so a handle that passes another one trades places with it, and the
// selection goes along.
export function GradientControl({ label, value, onChange }: Props) {
  const [chosen, setChosen] = useState(0)
  // Undo or opening a preset can leave fewer stops.
  const selected = Math.min(chosen, value.length - 1)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const endEdit = usePipeline((s) => s.endEdit)
  const canAdd = value.length < MAX_STOPS
  const canRemove = value.length > MIN_STOPS

  const select = (index: number) => {
    setChosen(index)
    handleAt(index)?.focus({ preventScroll: true })
  }
  const handleAt = (index: number) => track.current?.children[index] as HTMLElement | undefined

  /** Puts `stop` between `others`. Rendered at once, because a new handle has to exist to get the focus. */
  const place = (others: Gradient, stop: GradientStop) => {
    const { gradient, index } = insertStop(others, stop)
    flushSync(() => onChange(gradient))
    select(index)
  }

  const add = () => {
    if (!canAdd) return
    endEdit()
    const at = nextStopAt(value)
    place(value, { at, color: colorAt(value, at) })
  }

  const remove = () => {
    if (!canRemove) return
    // Always its own undo step, also right after moving the color with the arrow keys.
    endEdit()
    onChange(value.toSpliced(selected, 1))
    select(Math.min(selected, value.length - 2))
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary || !track.current) return
    const { left, width } = track.current.getBoundingClientRect()
    const at = (e.clientX - left) / width
    const distance = (i: number) => Math.abs(value[i].at - at) * width
    // Of handles on top of each other, the selected one wins: it is drawn on top.
    const nearest = value.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), selected)

    if (distance(nearest) <= REACH) {
      const stop = value[nearest]
      drag.current = { others: value.toSpliced(nearest, 1), stop, offset: stop.at - at }
      select(nearest)
    } else {
      if (value.length >= MAX_STOPS) return
      const stop = { at: toPlace(at), color: colorAt(value, at) }
      drag.current = { others: value, stop, offset: 0 }
      place(value, stop)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !track.current) return
    const { left, width } = track.current.getBoundingClientRect()
    const { others, stop, offset } = drag.current
    place(others, { ...stop, at: toPlace((e.clientX - left) / width + offset) })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const { at } = value[selected]
    const step = e.shiftKey ? 0.1 : 0.01
    const places: Record<string, number> = {
      ArrowLeft: at - step,
      ArrowDown: at - step,
      ArrowRight: at + step,
      ArrowUp: at + step,
      Home: 0,
      End: 1,
    }
    if (e.key === 'Delete' || e.key === 'Backspace') remove()
    else if (e.key in places) place(value.toSpliced(selected, 1), { ...value[selected], at: toPlace(places[e.key]) })
    else return
    e.preventDefault()
  }

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 text-sm text-neutral-300">
      <span>{label}</span>
      <div
        data-gradient-bar
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onLostPointerCapture={() => (drag.current = null)}
        // The browser would move the focus to what is under the pointer; select() decides that here.
        onMouseDown={(e) => e.preventDefault()}
        className="cursor-pointer touch-none rounded-md border border-neutral-700 px-2.5 select-none"
        style={{ background: `${gradientToCss(value)} content-box, ${endColors(value)}` }}
      >
        <div ref={track} className="relative h-7">
          {value.map(({ at, color }, i) => (
            <div
              key={i}
              role="slider"
              tabIndex={0}
              aria-label={`Color ${i + 1}, ${rgbToHex(color)}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(at * 100)}
              aria-valuetext={`${Math.round(at * 100)}%`}
              onFocus={() => setChosen(i)}
              onKeyDown={onKeyDown}
              className={`absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-white ${
                i === selected ? 'z-10 scale-125 ring-2 ring-black' : 'ring-1 ring-black/60'
              }`}
              style={{ left: `${at * 100}%`, backgroundColor: rgbToHex(color) }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Selected color"
            value={rgbToHex(value[selected].color)}
            onChange={(e) => onChange(value.with(selected, { ...value[selected], color: hexToRgb(e.target.value) }))}
            className="h-7 w-12 cursor-pointer rounded border border-neutral-700 bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
          />
          <span className="text-neutral-400 tabular-nums">at {Math.round(value[selected].at * 100)}%</span>
        </label>
        <div className="flex gap-2">
          {canAdd && <Button onClick={add}>Add color</Button>}
          {canRemove && <Button onClick={remove}>Remove</Button>}
        </div>
      </div>
      <p className="text-neutral-500">
        {canAdd
          ? 'Click the bar to add a color; drag a dot or use arrow keys to move it.'
          : `${MAX_STOPS} colors is the most.`}
      </p>
    </div>
  )
}

/** Continues the first and last color under the bar's padding, which leaves room for the outer handles. */
function endColors(gradient: Gradient) {
  const [first, last] = [gradient[0], gradient[gradient.length - 1]].map(({ color }) => rgbToHex(color))
  return `linear-gradient(to right, ${first} 50%, ${last} 50%)`
}
