// Creating the WebGL2 context. All GL code lives in src/gl/ (context.md →
// Tech stack); the rest of the app never calls WebGL directly.

export class GLUnavailableError extends Error {
  constructor() {
    super(
      "This browser or GPU doesn't support WebGL2, which SIP needs to process images. " +
        'Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is turned on.',
    )
    this.name = 'GLUnavailableError'
  }
}

/**
 * Gets a WebGL2 context for `canvas`.
 *
 * Calling this again on the same canvas returns the *same* context (that's
 * how getContext works). So React cleanup must never "destroy" the context,
 * e.g. with WEBGL_lose_context: StrictMode's dev remount would then get back
 * a dead context on the same canvas. Cleanup deletes our own GL objects
 * (programs, textures, buffers) instead; the browser frees the context
 * itself once the canvas is gone.
 */
export function createContext(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2', {
    // Keep the defaults that match our pixel conventions (context.md):
    // the canvas has alpha and expects premultiplied colors, so the final
    // display shader premultiplies our straight-alpha frames.
    alpha: true,
    premultipliedAlpha: true,
    // Everything we draw is a full-screen image pass: no 3D edges to
    // smooth, and no depth or stencil tests. Turning these off saves GPU memory.
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (!gl) throw new GLUnavailableError()
  return gl
}
