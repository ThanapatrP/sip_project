import { type FillOptions, floodFill } from './floodFill'

// Runs floodFill() on another thread, so a big image doesn't freeze the page.
// `self` is typed as a window here, whose postMessage has other arguments.
const worker = self as unknown as Worker

self.onmessage = ({ data }: MessageEvent<FillJob>) => {
  const { id, image, options } = data
  const pixels = floodFill(image, options)
  // The second list hands the memory over instead of copying it.
  worker.postMessage({ id, pixels } satisfies FillResult, [pixels.buffer])
}

export interface FillJob {
  readonly id: number
  readonly image: { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray<ArrayBuffer> }
  readonly options: FillOptions
}

export interface FillResult {
  readonly id: number
  readonly pixels: Uint8ClampedArray<ArrayBuffer>
}
