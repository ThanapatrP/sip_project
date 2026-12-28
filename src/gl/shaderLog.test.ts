import { describe, expect, it } from 'vitest'
import { parseShaderLog } from './shaderLog'

describe('parseShaderLog', () => {
  it('parses ANGLE errors and drops the summary line', () => {
    const log =
      "ERROR: 0:4: 'foo' : undeclared identifier\n" +
      "ERROR: 0:4: '=' : dimension mismatch\n" +
      '2 compilation errors.  No code generated.\n\n'
    expect(parseShaderLog(log)).toEqual([
      { severity: 'error', line: 4, message: "'foo' : undeclared identifier" },
      { severity: 'error', line: 4, message: "'=' : dimension mismatch" },
    ])
  })

  it('parses warnings', () => {
    expect(parseShaderLog("WARNING: 0:7: 'x' : unused variable")).toEqual([
      { severity: 'warning', line: 7, message: "'x' : unused variable" },
    ])
  })

  it('treats line 0 as no line', () => {
    expect(parseShaderLog("ERROR: 0:0: 'main' : function not defined")).toEqual([
      { severity: 'error', line: undefined, message: "'main' : function not defined" },
    ])
  })

  it('parses the NVIDIA driver format', () => {
    expect(parseShaderLog('0(12) : error C1008: undefined variable "foo"')).toEqual([
      { severity: 'error', line: 12, message: 'undefined variable "foo"' },
    ])
  })

  it('keeps unrecognized lines as messages without a line', () => {
    expect(parseShaderLog("Fragment shader output 'color' is not declared\0")).toEqual([
      { severity: 'error', message: "Fragment shader output 'color' is not declared" },
    ])
  })

  it('returns nothing for an empty log', () => {
    expect(parseShaderLog('')).toEqual([])
  })
})
