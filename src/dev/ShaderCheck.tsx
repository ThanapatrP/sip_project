// Dev-only page for checking the GL module: type an effect and see whether it
// compiles and links, or which lines are wrong. Code that starts with
// `#version` is compiled as it is, without the shared header.
// Open http://localhost:5173/?shader-check while `npm run dev` runs.
// Not included in production builds (see main.tsx).

import { useMemo, useState } from 'react'
import { createContext, createEffectProgram, createProgram, FULLSCREEN_VERTEX_SHADER, ShaderError } from '../gl'
import { ShaderErrorPanel } from '../ui/ShaderErrorPanel'

const SAMPLE = `void fragment() {
  // Try breaking something: misspell a name, or delete a semicolon.
  vec4 c = texture(PREV, UV);
  COLOR = vec4(1.0 - c.rgb, c.a);
}
`

// One context for the whole page, on a canvas that is never shown:
// compiling doesn't need anything on screen. Created on first use.
let gl: WebGL2RenderingContext | undefined
const getGL = () => (gl ??= createContext(document.createElement('canvas')))

type Result = { ok: true } | { ok: false; error: unknown }

function check(source: string): Result {
  try {
    const context = getGL()
    // Only checking: delete the program right away so nothing piles up on the GPU.
    context.deleteProgram(
      source.startsWith('#version')
        ? createProgram(context, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: source })
        : createEffectProgram(context, source),
    )
    return { ok: true }
  } catch (error) {
    return { ok: false, error }
  }
}

export default function ShaderCheck() {
  const [source, setSource] = useState(SAMPLE)
  // Recompiles on every keystroke. Fine for small test shaders; the real
  // editor (task 5.6) waits until typing stops.
  const result = useMemo(() => check(source), [source])

  return (
    <div className="flex h-dvh flex-col gap-3 bg-neutral-900 p-4 text-neutral-200">
      <h1 className="text-sm font-medium text-neutral-400">Shader check (dev only)</h1>
      <div className="flex min-h-0 flex-1 gap-4">
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          className="w-1/2 resize-none rounded-md border border-neutral-800 bg-neutral-950 p-3 font-mono text-sm"
        />
        <div className="w-1/2 overflow-y-auto">
          {result.ok ? (
            <p className="text-sm text-green-400">Compiled and linked.</p>
          ) : result.error instanceof ShaderError ? (
            <ShaderErrorPanel error={result.error} />
          ) : (
            <p role="alert" className="text-sm text-red-300">
              {(result.error as Error).message}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
