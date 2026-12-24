import type { ShaderError } from '../gl'

const TITLE = {
  vertex: "Vertex shader didn't compile",
  fragment: "Fragment shader didn't compile",
  link: "Shaders didn't link",
} as const

/** Lists a shader's errors, each with the source line it points at. */
export function ShaderErrorPanel({ error }: { error: ShaderError }) {
  const lines = error.source?.split('\n')

  return (
    <div role="alert" className="rounded-md border border-red-900 bg-red-950/60 p-3 text-sm text-red-100">
      <p className="mb-2 font-medium">{TITLE[error.stage]}</p>
      {error.diagnostics.length === 0 ? (
        // Some drivers return an empty log; say so instead of showing nothing.
        <p className="text-red-200/80">The GPU driver gave no details.</p>
      ) : (
        <ul className="space-y-2">
          {error.diagnostics.map((d, i) => {
            const code = d.line !== undefined ? lines?.[d.line - 1] : undefined
            return (
              <li key={i}>
                <p>
                  {d.line !== undefined && <span className="mr-2 text-red-300 tabular-nums">Line {d.line}</span>}
                  {d.severity === 'warning' && <span className="mr-2 text-amber-300">Warning</span>}
                  {d.message}
                </p>
                {code !== undefined && (
                  <pre className="mt-1 overflow-x-auto rounded bg-black/40 px-2 py-1 font-mono text-xs text-red-200">
                    <span className="mr-3 text-red-400/60 select-none">{d.line}</span>
                    {code}
                  </pre>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
