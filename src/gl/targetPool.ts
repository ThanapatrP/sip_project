// Reuses render targets instead of creating a new one for every pass.
//
// Dragging a slider re-runs passes up to 60 times a second, and at 2048 × 2048
// every output is 16 MB. Creating and deleting that much GPU memory on each
// step is slow, while the sizes needed are nearly always the same as last
// time. So a released target is kept, and handed out again to the next pass
// that needs exactly that size.

interface Size {
  readonly width: number
  readonly height: number
}

interface PoolOptions<T> {
  create(width: number, height: number): T
  destroy(target: T): void
  /** How many unused targets to keep. More would only hold on to GPU memory. */
  maxFree: number
}

/** T is a RenderTarget in the app. The tests use plain objects, which need no GPU. */
export class TargetPool<T extends Size> {
  private readonly options: PoolOptions<T>
  /** Unused targets, the longest unused first. Short, so searching it is quick. */
  private readonly free: T[] = []

  constructor(options: PoolOptions<T>) {
    this.options = options
  }

  /** A target of exactly this size. Its pixels can be left over from an earlier use. */
  acquire(width: number, height: number): T {
    const i = this.free.findLastIndex((t) => t.width === width && t.height === height)
    return i >= 0 ? this.free.splice(i, 1)[0] : this.options.create(width, height)
  }

  /** Gives a target back. The caller must not use it any more. */
  release(target: T) {
    this.free.push(target)
    // Drops the longest unused one, so sizes that are no longer needed disappear by themselves.
    if (this.free.length > this.options.maxFree) this.options.destroy(this.free.shift()!)
  }

  /** Destroys all unused targets. */
  clear() {
    for (const target of this.free.splice(0)) this.options.destroy(target)
  }
}
