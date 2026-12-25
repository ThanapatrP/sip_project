import { PICO8 } from '../color/palettes'
import type { DitherSettings } from '../gl'

/**
 * The one hardcoded effect; only its strength can be changed in the UI
 * (task 1.8). Phase 2 replaces this with block params.
 */
export const DITHER: Omit<DitherSettings, 'strength'> = {
  palette: PICO8,
  matrixSize: 4,
  // Always 1 working pixel per matrix cell, since the working copy is at most
  // 2048 px. A full-size export gets bigger cells, so it looks like the preview.
  cellSize: 0.0005,
}
