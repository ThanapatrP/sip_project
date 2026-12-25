import { defineEffect } from '../pipeline/effect'

/** Adds the same amount to every channel. Frames are 8-bit, so what goes past black or white is cut off. */
export const brightness = defineEffect({
  id: 'brightness',
  name: 'Brightness',
  version: 1,
  params: {
    // Not 0 by default, so that adding the block visibly does something.
    amount: { type: 'float', label: 'Amount', min: -1, max: 1, step: 0.01, default: 0.1 },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `
uniform float u_amount;

void fragment() {
  vec4 c = texture(PREV, UV);
  COLOR = vec4(c.rgb + u_amount, c.a);
}
`,
        uniforms: ({ params }) => ({ u_amount: params.amount }),
      },
    },
  ],
})
