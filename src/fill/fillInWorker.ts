import type { FillOptions } from './floodFill'
import type { FillJob, FillResult } from './floodFill.worker'

interface Waiting {
  readonly job: FillJob
  resolve(pixels: Uint8ClampedArray<ArrayBuffer>): void
  reject(reason: Error): void
}

let worker: Worker | null = null
let lastId = 0
/** The job the worker is busy with. */
let running: Waiting | null = null
/** The one after that. Only the newest: while a slider is dragged, nobody needs the ones in between. */
let next: Waiting | null = null

/**
 * floodFill() on another thread. Takes over the memory of `image`, so the
 * caller can't use it any more. If a newer call comes while this one is still
 * waiting its turn, this one is rejected. The pipeline ignores that, because
 * it runs one block at a time, so a newer call means a newer run.
 */
export function fillInWorker(image: FillJob['image'], options: FillOptions): Promise<Uint8ClampedArray<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    next?.reject(new Error('Replaced by a newer fill.'))
    next = { job: { id: ++lastId, image, options }, resolve, reject }
    if (!running) startNext()
  })
}

function startNext() {
  running = next
  next = null
  if (!running) return
  worker ??= createWorker()
  worker.postMessage(running.job, [running.job.image.data.buffer])
}

function createWorker(): Worker {
  const created = new Worker(new URL('./floodFill.worker.ts', import.meta.url), { type: 'module' })
  created.onmessage = ({ data }: MessageEvent<FillResult>) => {
    if (data.id !== running?.job.id) return
    running.resolve(data.pixels)
    startNext()
  }
  // Also when the worker's file can't be loaded. Start with a new one next time.
  created.onerror = () => {
    created.terminate()
    worker = null
    running?.reject(new Error("Couldn't fill the picked areas. Try again, or reload the page."))
    startNext()
  }
  return created
}
