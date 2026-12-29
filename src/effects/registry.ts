// Every built-in effect. To add one: write its file, then list it here. The
// engine, the block list and the settings panel all work from this list.

import type { AnyEffect } from '../pipeline/effect'
import { bayerDither } from './bayerDither'
import { chromaKey } from './chromaKey'
import { colorControl } from './colorControl'
import { cropExtend } from './cropExtend'
import { downscale } from './downscale'
import { edgeLines } from './edgeLines'
import { gradient } from './gradient'
import { gradientMap } from './gradientMap'
import { halftone } from './halftone'
import { invert } from './invert'
import { paletteSnap } from './paletteSnap'
import { posterize } from './posterize'
import { replaceColors } from './replaceColors'
import { stickerOutline } from './stickerOutline'
import { upscale } from './upscale'

/** In the order the "add effect" list shows them. */
export const EFFECTS: readonly AnyEffect[] = [
  bayerDither,
  paletteSnap,
  posterize,
  halftone,
  edgeLines,
  gradient,
  gradientMap,
  replaceColors,
  chromaKey,
  stickerOutline,
  colorControl,
  invert,
  downscale,
  upscale,
  cropExtend,
]

const byId = new Map(EFFECTS.map((effect) => [effect.id, effect]))

/** The effect a preset means by `id`, or `undefined` if this version of the app doesn't have it. */
export function findEffect(id: string): AnyEffect | undefined {
  return byId.get(id)
}
