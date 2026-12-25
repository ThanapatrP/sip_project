import { PICO8 } from '../color/palettes'
import type { DitherSettings } from '../gl'

/**
 * The one hardcoded effect; only its strength can be changed in the UI
 * (task 1.8). Phase 2 replaces this with block params.
 */
export const DITHER: Omit<DitherSettings, 'strength'> = {
  palette: PICO8,
  matrixSize: 4,
  // ≈ 2 working pixels per matrix cell on a 2048 × 1365 working copy.
  cellSize: 0.0015,
}
