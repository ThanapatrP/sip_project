// Describing an effect's settings. One description per param drives
// everything: its control in the UI, its default value, and the TypeScript type
// of the values the effect receives. Presets store only the values, by name
// (except points, which belong to one image).

import type { Gradient } from '../color/gradient'
import type { Palette } from '../color/palettes'
import type { RGB } from '../color/rgb'
import type { ImagePoint } from './frame'

type ShowIfValue = string | number | boolean

/** What all kinds of params have. */
interface ParamBase {
  readonly label: string
  /**
   * Shows the control only while other params have these values, for settings
   * that do nothing otherwise. The value itself is kept, and saved in presets.
   * A list means any of its values.
   */
  readonly showIf?: Readonly<Record<string, ShowIfValue | readonly ShowIfValue[]>>
}

/** Shown as a slider. */
export interface NumberParam extends ParamBase {
  readonly type: 'float' | 'int'
  /** Shown after the value. '%' also shows 0.2 as 20; the value itself stays 0.2. */
  readonly unit?: '%' | 'px' | '°'
  readonly min: number
  readonly max: number
  /** Slider step. Left out: 1 for int, smooth for float. */
  readonly step?: number
  readonly default: number
}

/** Shown as a checkbox. */
export interface BoolParam extends ParamBase {
  readonly type: 'bool'
  readonly default: boolean
}

/** Shown as a color picker. */
export interface ColorParam extends ParamBase {
  readonly type: 'color'
  readonly default: RGB
}

/** Shown as a dropdown. Built-in effects only: custom shaders have no hint for it. */
export interface SelectParam extends ParamBase {
  readonly type: 'select'
  readonly options: readonly (string | number)[]
  /** Must be one of `options`. TypeScript doesn't check that; the registry test will (task 2.8). */
  readonly default: string | number
  /** What the dropdown shows for an option. Left out: the option itself. */
  readonly optionLabels?: Readonly<Record<string, string>>
}

/**
 * A list of 1 to MAX_PALETTE colors. Shown as swatches, with a place to drop an
 * image to take them from. Only the colors are kept, not the image.
 */
export interface PaletteParam extends ParamBase {
  readonly type: 'palette'
  readonly default: Palette
}

/** Colors that run into each other. Shown as a bar with a handle for each color. Built-in effects only. */
export interface GradientParam extends ParamBase {
  readonly type: 'gradient'
  readonly default: Gradient
}

/**
 * Places on the picture, picked by clicking on the preview. They belong to the
 * opened image: presets leave them out, and opening another image removes them.
 */
export interface PointsParam extends ParamBase {
  readonly type: 'points'
  readonly default: readonly ImagePoint[]
}

export type Param = NumberParam | BoolParam | ColorParam | SelectParam | PaletteParam | GradientParam | PointsParam

/** An effect's params by name. The names are what presets store, so renaming one breaks old presets. */
export type ParamSchema = Readonly<Record<string, Param>>

/** The type of one param's value, worked out from its description. */
export type ParamValue<P extends Param> = P extends NumberParam
  ? number
  : P extends BoolParam
    ? boolean
    : P extends ColorParam
      ? RGB
      : P extends SelectParam
        ? P['options'][number] // one of the listed options, e.g. 2 | 4 | 8
        : P extends PaletteParam
          ? Palette
          : P extends GradientParam
            ? Gradient
            : P extends PointsParam
              ? readonly ImagePoint[]
              : never

/**
 * The values for a whole schema: { strength: { type: 'float', … } } becomes
 * { strength: number }. Read-only, because a changed setting makes a new
 * object; that is how the engine will notice what to re-run (task 2.7).
 */
export type ParamValues<S extends ParamSchema> = { readonly [K in keyof S]: ParamValue<S[K]> }

/** The values a new block starts with. */
export function defaultParams<S extends ParamSchema>(schema: S): ParamValues<S> {
  // fromEntries forgets which key had which type, so TypeScript needs the cast.
  return Object.fromEntries(Object.entries(schema).map(([name, param]) => [name, param.default])) as ParamValues<S>
}

/** Whether a param's control has any effect right now (see `showIf`). */
export function isShown(param: Param, params: ParamValues<ParamSchema>): boolean {
  return Object.entries(param.showIf ?? {}).every(([name, value]) =>
    [value].flat().includes(params[name] as ShowIfValue),
  )
}
