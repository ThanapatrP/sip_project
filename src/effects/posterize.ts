import { defineEffect } from '../pipeline/effect'

/**
 * Leaves only a few values per color channel, so smooth gradients become flat
 * areas with hard edges, like a screen-printed poster.
 *
 * Red, green and blue are cut separately, so 4 levels can still give 4 × 4 × 4
 * = 64 colors. For a few colors that come from the image itself there will be
 * Palette snap (task 3.7).
 */
export const posterize = defineEffect({
  id: 'posterize',
  name: 'Posterize',
  version: 1,
  params: {
    levels: { type: 'int', label: 'Levels per channel', min: 2, max: 16, default: 4 },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        // The same math as posterizeValue() in color/posterizeReference.ts,
        // which explains it and is the tested copy. In whole numbers, because
        // with fractions a value right on an edge could be rounded either way,
        // depending on the GPU.
        fragment: /* glsl */ `
uniform int u_levels;

void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  ivec3 value = ivec3(round(c.rgb * 255.0));
  ivec3 bin = value * u_levels / 256;  // dividing ints rounds down
  int last = u_levels - 1;
  ivec3 level = (bin * 255 * 2 + last) / (last * 2);  // bin * 255 / last, rounded to nearest
  COLOR = vec4(vec3(level) / 255.0, c.a);
}
`,
        uniforms: ({ params }) => ({ u_levels: params.levels }),
      },
    },
  ],
})
