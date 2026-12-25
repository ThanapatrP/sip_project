import { useRef } from 'react'
import type { SourceImage } from '../image/sourceImage'
import { ACCEPTED_FORMATS_LABEL } from '../image/sourceImage'
import { ImageView } from './ImageView'
import { usePanZoom } from './view/usePanZoom'

interface Props {
  image: SourceImage | null
  error: string | null
  isDragging: boolean
  strength: number
  onOpenClick(): void
}

// The canvas area: a slim bar with the file info and view controls, the image
// below it (drag to pan, scroll to zoom), or an empty state asking for an image.
export function PreviewArea({ image, error, isDragging, strength, onOpenClick }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const { view, isPanning, fit, imageHandlers } = usePanZoom(viewportRef, image)

  return (
    <div className="flex h-full flex-col">
      {image && (
        <div className="flex items-center justify-between gap-4 border-b border-neutral-800 px-4 py-2 text-sm">
          <span className="truncate text-neutral-400">
            {image.name} · {image.width} × {image.height} px
            {image.bitmap.width !== image.width && (
              <span
                className="text-neutral-500"
                title="While you edit, effects run on a smaller working copy (at most 2048 px on the longest side)."
              >
                {' '}
                · editing at {image.bitmap.width} × {image.bitmap.height}
              </span>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {view && (
              <span className="w-14 text-right text-neutral-400 tabular-nums">
                {Math.round(view.scale * 100)}%
              </span>
            )}
            <Button onClick={fit} title="Center the image and fit it to the preview">
              Fit
            </Button>
            <Button onClick={onOpenClick}>Open image…</Button>
          </div>
        </div>
      )}

      <div ref={viewportRef} className="relative min-h-0 flex-1 overflow-hidden">
        {image ? (
          <ImageView
            image={image}
            view={view}
            strength={strength}
            isPanning={isPanning}
            handlers={imageHandlers}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-sm text-neutral-400">Drop an image here, or</p>
            <Button onClick={onOpenClick}>Open image…</Button>
            <p className="text-xs text-neutral-600">{ACCEPTED_FORMATS_LABEL}</p>
          </div>
        )}

        {isDragging && (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-lg border-2 border-dashed border-neutral-500 bg-neutral-900/80">
            <p className="text-sm text-neutral-200">Drop to open</p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="absolute inset-x-4 bottom-4 rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

function Button({ onClick, title, children }: { onClick(): void; title?: string; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="shrink-0 rounded-md bg-neutral-800 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-neutral-400"
    >
      {children}
    </button>
  )
}
