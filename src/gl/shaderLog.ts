// Turning the GPU compiler's error log into structured diagnostics.
//
// The log is plain text and its format isn't standardized: it depends on the
// browser and the GPU driver. Chrome, Edge and Safari all compile through
// ANGLE, which writes
//     ERROR: 0:12: 'foo' : undeclared identifier
// ("0" is the source string index, always 0 for us; "12" is the line).
// Some native drivers (e.g. NVIDIA on Linux Firefox) write
//     0(12) : error C1008: undefined variable "foo"
// Anything we don't recognize is kept as a message without a line number,
// so no error is ever hidden.

export interface ShaderDiagnostic {
  severity: 'error' | 'warning'
  /** 1-based line in the source that was compiled; undefined when the log gives none. */
  line?: number
  message: string
}

const ANGLE_LINE = /^(ERROR|WARNING):\s*\d+:(\d+):\s*(.*)$/
const DRIVER_LINE = /^\d+\((\d+)\)\s*:\s*(error|warning)\b[^:]*:\s*(.*)$/i
// ANGLE ends every failed log with a count, e.g. "2 compilation errors.  No code generated."
const SUMMARY_LINE = /^\d+ compilation errors?\.\s*No code generated\.?$/i

export function parseShaderLog(log: string): ShaderDiagnostic[] {
  const diagnostics: ShaderDiagnostic[] = []
  for (const raw of log.split('\n')) {
    // Some drivers end the log with a NUL character; trim() doesn't remove it.
    const text = raw.replace(/\0/g, '').trim()
    if (!text || SUMMARY_LINE.test(text)) continue

    const angle = ANGLE_LINE.exec(text)
    if (angle) {
      diagnostics.push(diagnostic(angle[1], angle[2], angle[3]))
      continue
    }
    const driver = DRIVER_LINE.exec(text)
    if (driver) {
      diagnostics.push(diagnostic(driver[2], driver[1], driver[3]))
      continue
    }
    diagnostics.push({ severity: 'error', message: text })
  }
  return diagnostics
}

function diagnostic(severity: string, line: string, message: string): ShaderDiagnostic {
  const n = Number(line)
  return {
    severity: severity.toLowerCase() === 'warning' ? 'warning' : 'error',
    // Line 0 means "not tied to a line" (e.g. a missing main()).
    line: n > 0 ? n : undefined,
    message,
  }
}
