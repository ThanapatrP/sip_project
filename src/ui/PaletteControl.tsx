import { type DragEvent, useEffect, useRef, useState } from 'react'
import { mainColors } from '../color/mainColors'
import { MAX_PALETTE, type Palette } from '../color/palettes'
import { sampleBitmap } from '../gl'
import { ACCEPTED_IMAGE_TYPES, decodeImage, firstImageFile, unsupportedMessage } from '../image/sourceImage'
import type { ImageSample } from '../pipeline/effect'
import { onEdit } from '../pipeline/store'
import { platform } from '../platform'
import { Button } from './Button'
import { ErrorMessage } from './Message'
import { Slider } from './Slider'
import { Swatches } from './Swatches'

interface Props {
  label: string
  value: Palette
  onChange(value: Palette): void
}

/** Where a palette's colors came from. */
interface Origin {
  name: string
  sample: ImageSample
  /** The number of colors asked for. The image can have fewer. */
  count: number
}

// A list of colors, taken from an image that is dropped or chosen here. Only the
// colors are the setting. The image is kept (as a small copy) just while this
// control is on screen, so that the number of colors can still be changed.
export function PaletteControl({ label, value, onChange }: Props) {
  // Looked up by the palette itself: undo brings back an earlier palette object,
  // and its image and number of colors come back with it.
  const [origins] = useState(() => new WeakMap<Palette, Origin>())
  const [isLoading, setIsLoading] = useState(false)
  const origin = origins.get(value)
  const source = isLoading ? undefined : origin
  const count = origin?.count ?? 8
  const [isOver, setIsOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => onEdit(() => setError(null)), [])
  // Decoding is async: if a second image is dropped meanwhile, only the newest counts.
  const latest = useRef(0)

  const apply = (next: Origin) => {
    const palette = mainColors(next.sample, next.count)
    origins.set(palette, next)
    onChange(palette)
  }

  const takeColors = async (files: readonly File[]) => {
    if (files.length === 0) return
    const id = ++latest.current
    // Hides the slider while decoding, so `count` can't change on the way.
    setIsLoading(true)
    setError(null)
    try {
      const file = firstImageFile(files)
      if (!file) throw new Error(unsupportedMessage(files[0]))
      const { bitmap } = await decodeImage(file)
      const sample = id === latest.current ? sampleBitmap(bitmap) : null
      bitmap.close()
      if (!sample) return
      apply({ name: file.name, sample, count })
    } catch (e) {
      if (id === latest.current) setError((e as Error).message)
    } finally {
      if (id === latest.current) setIsLoading(false)
    }
  }

  const choose = async () => {
    const file = await platform.pickFile(ACCEPTED_IMAGE_TYPES)
    if (file) takeColors([file])
  }

  // preventDefault() accepts the drop here, and also tells the window's own drop
  // handling to leave it alone (platform/index.ts → onFileDrop).
  const accept = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return false
    e.preventDefault()
    return true
  }

  return (
    <div className="flex flex-col gap-2 text-sm text-neutral-300">
      <span>{label}</span>
      <Swatches colors={value} label={label} />
      <div
        onDragOver={(e) => accept(e) && setIsOver(true)}
        onDragLeave={(e) => {
          // Moving onto something inside the area also counts as leaving it.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsOver(false)
        }}
        onDrop={(e) => {
          if (!accept(e)) return
          setIsOver(false)
          takeColors([...e.dataTransfer.files])
        }}
        className={`flex flex-col items-center gap-2 rounded-md border border-dashed p-3 text-center ${isOver ? 'border-neutral-300 bg-neutral-800' : 'border-neutral-700'}`}
      >
        <p className="max-w-full truncate text-neutral-400">
          {isLoading ? 'Opening…' : source ? `Colors from ${source.name}` : 'Drop an image to use its colors, or'}
        </p>
        <Button onClick={choose}>{source ? 'Choose another…' : 'Choose image…'}</Button>
      </div>
      {source && (
        <Slider label="Colors to take" value={count} min={2} max={MAX_PALETTE} step={1} onChange={(next) => apply({ ...source, count: next })} />
      )}
      {error && <ErrorMessage onClose={() => setError(null)}>{error}</ErrorMessage>}
    </div>
  )
}
