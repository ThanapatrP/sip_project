// Describing an effect's settings. One description per param drives
// everything: its control in the UI, its default value, and the TypeScript type
// of the values the effect receives. Presets store only the values, by name.

import type { RGB } from '../color/rgb'

/** Shown as a slider. */
export interface NumberParam {
  readonly type: 'float' | 'int'
  readonly label: string
  readonly min: number
  readonly max: number
  /** Slider step. Left out: 1 for int, smooth for float. */
  readonly step?: number
  readonly default: number
}

/** Shown as a checkbox. */
export interface BoolParam {
  readonly type: 'bool'
  readonly label: string
  readonly default: boolean
}

/** Shown as a color picker. */
export interface ColorParam {
  readonly type: 'color'
  readonly label: string
  readonly default: RGB
}

/** Shown as a dropdown. Built-in effects only: custom shaders have no hint for it. */
export interface SelectParam {
  readonly type: 'select'
  readonly label: string
  readonly options: readonly (string | number)[]
  /** Must be one of `options`. TypeScript doesn't check that; the registry test will (task 2.8). */
  readonly default: string | number
}

export type Param = NumberParam | BoolParam | ColorParam | SelectParam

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
