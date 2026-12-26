import { defineEffect } from '../pipeline/effect'

/** The smallest possible effect: one step, no settings. */
export const invert = defineEffect({
  id: 'invert',
  name: 'Invert',
  version: 1,
  params: {},
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `
void fragment() {
  vec4 c = texture(PREV, UV);
  COLOR = vec4(1.0 - c.rgb, c.a);
}
`,
        uniforms: () => ({}),
      },
    },
  ],
})
