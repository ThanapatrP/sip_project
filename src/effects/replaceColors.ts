import { edgeWidth } from '../fill/edgeWidth'
import { fillInWorker } from '../fill/fillInWorker'
import { defineEffect } from '../pipeline/effect'
import { toPixel } from '../pipeline/frame'

/**
 * Makes the areas around chosen points transparent, or gives them another
 * color. Only what is connected to a point changes, so unlike with Chroma key
 * the same color elsewhere in the picture stays. src/fill/floodFill.ts explains how.
 */
export const replaceColors = defineEffect({
  id: 'replace-colors',
  name: 'Replace colors',
  version: 1,
  params: {
    points: { type: 'points', label: 'Points', default: [] },
    fill: { type: 'select', label: 'Replace with', options: ['transparent', 'color'], default: 'transparent' },
    color: { type: 'color', label: 'Color', default: [1, 1, 1], showIf: { fill: 'color' } },
    // A distance in OKLab, where black to white is 1.
    tolerance: { type: 'float', label: 'Tolerance', min: 0, max: 0.5, step: 0.005, default: 0.1 },
    // How wide the mix of background and subject is, relative to the shorter side.
    softness: { type: 'float', label: 'Soft edges', unit: '%', min: 0, max: 0.01, step: 0.001, default: 0.002 },
  },
  isIdle: ({ points }) => points.length === 0,
  steps: [
    {
      kind: 'cpu',
      run: (input, { params, region }) =>
        fillInWorker(input, {
          points: params.points.map((point) => toPixel(point, region, input)),
          tolerance: params.tolerance,
          edge: edgeWidth(params.softness, input),
          color: params.fill === 'color' ? params.color : null,
        }),
    },
  ],
})
