import { hexToRgb } from '../color/rgb'
import { edgeWidth } from '../fill/edgeWidth'
import { fillInWorker } from '../fill/fillInWorker'
import { defineEffect } from '../pipeline/effect'
import { toPixel } from '../pipeline/frame'
import { GRADIENT_GLSL, gradientUniforms } from './gradientGlsl'

const SHAPES = ['linear', 'radial'] as const
const BLENDS = ['normal', 'multiply', 'screen', 'overlay'] as const
const AREAS = ['picture', 'color', 'picked', 'transparent'] as const

export type GradientShape = (typeof SHAPES)[number]
export type BlendMode = (typeof BLENDS)[number]

/**
 * Lays a gradient over the picture. It always spans the whole picture, and can
 * show in only a part of it: where the picture has a certain color, in areas
 * picked by clicking, or behind it where it is transparent.
 */
export const gradient = defineEffect({
  id: 'gradient',
  name: 'Gradient',
  version: 1,
  params: {
    gradient: {
      type: 'gradient',
      label: 'Colors',
      default: [
        { at: 0, color: hexToRgb('#4B2E9E') },
        { at: 1, color: hexToRgb('#FF9F45') },
      ],
    },
    shape: { type: 'select', label: 'Shape', options: SHAPES, default: 'linear' },
    angle: { type: 'int', label: 'Angle', unit: '°', min: -180, max: 180, default: 0, showIf: { shape: 'linear' } },
    applyTo: {
      type: 'select',
      label: 'Apply to',
      options: AREAS,
      optionLabels: { picture: 'whole picture', color: 'one color', picked: 'picked areas', transparent: 'transparent areas' },
      default: 'picture',
    },
    points: { type: 'points', label: 'Points', default: [], showIf: { applyTo: 'picked' } },
    color: { type: 'color', label: 'Color', default: hexToRgb('#E03C31'), showIf: { applyTo: 'color' } },
    // As in Chroma key and Replace colors: a distance in OKLab, where black to white is 1.
    tolerance: { type: 'float', label: 'Tolerance', min: 0, max: 0.5, step: 0.005, default: 0.1, showIf: { applyTo: ['color', 'picked'] } },
    softness: { type: 'float', label: 'Soft edges', min: 0, max: 0.5, step: 0.005, default: 0.05, showIf: { applyTo: 'color' } },
    shades: { type: 'float', label: 'Include shadows', unit: '%', min: 0, max: 1, step: 0.01, default: 0.3, showIf: { applyTo: 'color' } },
    // Relative to the shorter side.
    edge: { type: 'float', label: 'Soft edges', unit: '%', min: 0, max: 0.01, step: 0.001, default: 0.002, showIf: { applyTo: 'picked' } },
    // Transparent areas have no color to blend with.
    blend: { type: 'select', label: 'Blend', options: BLENDS, default: 'overlay', showIf: { applyTo: ['picture', 'color', 'picked'] } },
    strength: { type: 'float', label: 'Strength', unit: '%', min: 0, max: 1, step: 0.01, default: 1 },
  },
  isIdle: ({ applyTo, points }) => applyTo === 'picked' && points.length === 0,
  steps: [
    {
      // Makes the picked areas transparent, as in Replace colors. The next step
      // compares that with INPUT: what is missing is where the gradient goes.
      kind: 'cpu',
      isIdle: ({ applyTo }) => applyTo !== 'picked',
      uses: ['points', 'tolerance', 'edge'],
      run: (input, { params, region }) =>
        fillInWorker(input, {
          points: params.points.map((point) => toPixel(point, region, input)),
          tolerance: params.tolerance,
          edge: edgeWidth(params.edge, input),
          color: null,
        }),
    },
    {
      kind: 'gpu',
      pass: {
        // The same steps as color/gradientReference.ts, which explains them and is the tested copy.
        fragment: /* glsl */ `${GRADIENT_GLSL}
uniform sampler2D INPUT;   // the picture; PREV is without the picked areas
uniform int u_shape;       // the positions in SHAPES, AREAS and BLENDS
uniform int u_applyTo;
uniform int u_blend;
uniform vec2 u_direction;
uniform float u_strength;
uniform vec3 u_color;
uniform float u_tolerance;
uniform float u_softness;
uniform float u_shades;

float place() {
  vec2 p = gl_FragCoord.xy - RESOLUTION * 0.5;
  if (u_shape == 1) return min(length(p) / (length(RESOLUTION) * 0.5), 1.0);
  return clamp(0.5 + dot(p, u_direction) / dot(RESOLUTION, abs(u_direction)), 0.0, 1.0);
}

vec3 blend(vec3 c, vec3 g) {
  if (u_blend == 1) return c * g;
  if (u_blend == 2) return 1.0 - (1.0 - c) * (1.0 - g);
  if (u_blend == 3) return mix(2.0 * c * g, 1.0 - 2.0 * (1.0 - c) * (1.0 - g), vec3(greaterThan(c, vec3(0.5))));
  return g;
}

// How much a color looks like the chosen one, or a shade of it.
float color_share(vec3 rgb) {
  vec3 lab = srgb_to_oklab(rgb);
  vec3 key = srgb_to_oklab(u_color);
  float shade = clamp(dot(lab, key) / max(dot(key, key), 1e-6), 1.0 - u_shades, 1.0 + u_shades);
  return 1.0 - clamp((distance(lab, key * shade) - u_tolerance) / max(u_softness, 1e-4), 0.0, 1.0);
}

void fragment() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(INPUT, p, 0);
  vec3 g = gradient_color(place());

  if (u_applyTo == 3) {  // transparent areas: the gradient goes behind the picture
    float back = u_strength * (1.0 - c.a);
    float alpha = c.a + back;
    COLOR = alpha > 0.0 ? vec4((c.rgb * c.a + g * back) / alpha, alpha) : vec4(0.0);
    return;
  }

  float share = 1.0;
  vec3 area = c.rgb;  // the area's part of this pixel's color
  if (u_applyTo == 1) share = color_share(c.rgb);
  if (u_applyTo == 2) {
    vec4 rest = texelFetch(PREV, p, 0);
    share = c.a > 0.0 ? clamp(1.0 - rest.a / c.a, 0.0, 1.0) : 0.0;
    if (share > 0.0) area = clamp((c.rgb - (1.0 - share) * rest.rgb) / share, 0.0, 1.0);
  }
  COLOR = vec4(clamp(c.rgb + share * u_strength * (blend(area, g) - area), 0.0, 1.0), c.a);
}
`,
        uniforms({ params }) {
          const angle = (params.angle * Math.PI) / 180
          return {
            ...gradientUniforms(params.gradient),
            u_shape: SHAPES.indexOf(params.shape),
            u_applyTo: AREAS.indexOf(params.applyTo),
            u_blend: BLENDS.indexOf(params.blend),
            // Minus, so that it turns counterclockwise even though y points down.
            u_direction: [Math.cos(angle), -Math.sin(angle)],
            u_strength: params.strength,
            u_color: params.color,
            u_tolerance: params.tolerance,
            u_softness: params.softness,
            u_shades: params.shades,
          }
        },
      },
    },
  ],
})
