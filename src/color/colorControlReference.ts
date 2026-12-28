// CPU copy of the color control shader's math (src/effects/colorControl.ts,
// which explains it), used only by the tests. Change the two together.

import { contrastGain } from '../effects/colorControl'
import { linearToSrgb, oklabToLinear, srgbToOklab } from './oklab'
import type { RGB } from './rgb'

export interface ColorControls {
  brightness: number
  contrast: number
  /** In degrees. */
  hue: number
  saturation: number
}

const shows = (lin: RGB) => lin.every((v) => v > -0.0005 && v < 1.0005)

export function controlColor(color: RGB, { brightness, contrast, hue, saturation }: ColorControls): RGB {
  const gain = contrastGain(contrast)
  const rgb = color.map((v) => Math.min(Math.max((v + brightness - 0.5) * gain + 0.5, 0), 1)) as unknown as RGB
  if (hue === 0 && saturation === 0) return rgb

  const [L, a, b] = srgbToOklab(rgb)
  const sin = Math.sin((hue * Math.PI) / 180)
  const cos = Math.cos((hue * Math.PI) / 180)
  const newA = (a * cos - b * sin) * (1 + saturation)
  const newB = (a * sin + b * cos) * (1 + saturation)
  const linear = (vividness: number) => oklabToLinear([L, newA * vividness, newB * vividness])

  let fits = 1
  if (!shows(linear(1))) {
    fits = 0
    let tooMuch = 1
    for (let i = 0; i < 14; i++) {
      const middle = (fits + tooMuch) / 2
      if (shows(linear(middle))) fits = middle
      else tooMuch = middle
    }
  }
  return linear(fits).map(linearToSrgb) as unknown as RGB
}
