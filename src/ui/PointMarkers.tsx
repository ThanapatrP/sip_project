import type { ImagePoint } from '../pipeline/frame'
import type { Size, View } from './view/viewTransform'

interface Props {
  points: readonly ImagePoint[]
  /** The opened image, which the points are fractions of. */
  image: Size
  view: View
}

/**
 * A dot on the preview for every picked point. They stay the same size at any
 * zoom. A dot turns red under the mouse, because a click there removes it. The
 * click itself is handled by the preview (PreviewArea.tsx), like all others.
 */
export function PointMarkers({ points, image, view }: Props) {
  return points.map((point, i) => (
    <div
      key={i}
      data-point
      // Bigger than the dot: as far as a click reaches (MARKER_REACH in PreviewArea.tsx).
      className="group absolute top-0 left-0 -mt-3 -ml-3 flex size-6 cursor-pointer items-center justify-center rounded-full"
      style={{
        transform: `translate(${view.x + point.x * image.width * view.scale}px, ${view.y + point.y * image.height * view.scale}px)`,
      }}
    >
      {/* White with a dark ring, to stand out on any color. */}
      <div className="size-3 rounded-full border-2 border-white bg-neutral-900 ring-1 ring-black group-hover:bg-red-500" />
    </div>
  ))
}
