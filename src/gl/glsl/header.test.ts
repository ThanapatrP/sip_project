import { describe, expect, it } from 'vitest'
import { effectFragmentShader } from './header'

const CODE = 'void fragment() {\n  COLOR = texture(PREV, UV);\n}'

describe('effectFragmentShader', () => {
  const lines = effectFragmentShader(CODE).split('\n')

  it('puts #version on the first line, where GLSL requires it', () => {
    expect(lines[0]).toBe('#version 300 es')
  })

  it("restarts the line count right before the effect's code", () => {
    const start = lines.indexOf('#line 1') + 1
    expect(lines.slice(start, start + 3)).toEqual(CODE.split('\n'))
  })

  it('calls fragment() even when the code ends in a comment', () => {
    const source = effectFragmentShader(`${CODE} // done`)
    expect(source).toMatch(/\/\/ done\nvoid main\(\) \{ fragment\(\); \}/)
  })

  // Shared presets rely on these, so removing or retyping one must fail a test.
  it.each([
    'uniform sampler2D PREV;',
    'uniform sampler2D ORIGINAL;',
    'uniform float TIME;',
    'uniform vec2 RESOLUTION;',
    'uniform vec2 PIXEL_SIZE;',
    'in vec2 UV;',
    'out vec4 COLOR;',
    '#define MAX_PALETTE 32',
    'vec3 srgb_to_linear(vec3 c) {',
    'vec3 srgb_to_oklab(vec3 c) {',
  ])('declares %s', (declaration) => {
    expect(lines).toContain(declaration)
  })
})
