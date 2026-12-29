// Presets: the pipeline as plain JSON and back. The format is specified in
// context.md → Features → Presets, and files people have saved depend on it.
//
// Anything can be in a preset file: typos, values out of range, or effects from
// a newer version of the app. So reading one checks everything, and says what
// is wrong and in which block, instead of failing later inside a shader.

import { type Gradient, MAX_STOPS, MIN_STOPS } from '../color/gradient'
import { MAX_PALETTE, type Palette } from '../color/palettes'
import type { RGB } from '../color/rgb'
import { findEffect } from '../effects/registry'
import { type Block, createBlock } from './block'
import type { AnyEffect } from './effect'
import type { Param, ParamSchema, ParamValue } from './params'

/** The version of the file format, not of the app or of any effect. */
const FORMAT = 1

/** What a preset holds besides its blocks. All of it is kept when a preset is opened and saved again. */
export interface PresetInfo {
  readonly name?: string
  readonly note?: string
  /** For effects that use randomness. None do yet. */
  readonly seed?: number
}

export interface Preset {
  readonly info: PresetInfo
  readonly blocks: readonly Block[]
}

/** The message is meant for the user. */
export class PresetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PresetError'
  }
}

/** Ready for JSON.stringify(), which leaves out the fields that are undefined. */
export function presetToJson({ info, blocks }: Preset) {
  return {
    format: FORMAT,
    name: info.name,
    note: info.note,
    seed: info.seed,
    blocks: blocks.map(({ effect, name, note, params, enabled }) => ({
      type: 'builtin',
      effect: effect.id,
      version: effect.version,
      name,
      note,
      params: withoutPoints(params, effect.params),
      enabled: enabled ? undefined : false, // true is the default, so it isn't written
    })),
  }
}

/**
 * Points belong to the image they were picked on, and a preset is for any image.
 * The block itself is saved, so whoever opens the preset sees where it goes.
 */
function withoutPoints(params: Block['params'], schema: ParamSchema) {
  return Object.fromEntries(Object.entries(params).filter(([name]) => schema[name].type !== 'points'))
}

/**
 * Checks parsed JSON and turns it into a preset. Throws a PresetError if
 * something is wrong. Params that are missing get their default. Fields the
 * format doesn't have are ignored, but unknown *params* are an error: that is
 * nearly always a typo, which would otherwise look like a setting that does nothing.
 */
export function presetFromJson(data: unknown, find: (id: string) => AnyEffect | undefined = findEffect): Preset {
  if (!isObject(data) || !('format' in data) || !Array.isArray(data.blocks)) {
    throw new PresetError("This isn't a SIP preset: it needs a \"format\" and a list of \"blocks\".")
  }
  if (data.format !== FORMAT) {
    throw new PresetError(
      typeof data.format === 'number' && data.format > FORMAT
        ? 'This preset was made with a newer version of SIP.'
        : `Unknown preset format ${JSON.stringify(data.format)}. This version of SIP reads format ${FORMAT}.`,
    )
  }
  return {
    info: {
      name: optional(data, 'name', 'string', 'The preset'),
      note: optional(data, 'note', 'string', 'The preset'),
      seed: optional(data, 'seed', 'number', 'The preset'),
    },
    blocks: data.blocks.map((block, i) => blockFromJson(block, `Block ${i + 1}`, find)),
  }
}

function blockFromJson(data: unknown, label: string, find: (id: string) => AnyEffect | undefined): Block {
  if (!isObject(data)) throw new PresetError(`${label} must be an object.`)
  if (data.type === 'custom') {
    throw new PresetError(`${label} is a custom shader block, which this version of SIP can't run yet.`)
  }
  if (data.type !== 'builtin') throw new PresetError(`${label}: "type" must be "builtin".`)

  if (typeof data.effect !== 'string') throw new PresetError(`${label}: "effect" must be the id of an effect.`)
  const effect = find(data.effect)
  if (!effect) throw new PresetError(`${label}: this version of SIP has no effect "${data.effect}".`)
  const where = `${label} (${effect.id})`

  // Required, so that improving an effect later can't silently change old presets.
  const { version } = data
  const isOlder = typeof version === 'number' && Number.isInteger(version) && version >= 1 && version < effect.version
  if (version !== effect.version && !(isOlder && effect.upgrade)) {
    const found = data.version === undefined ? 'missing' : JSON.stringify(data.version)
    throw new PresetError(`${where}: "version" is ${found}, but this version of SIP needs ${effect.version}.`)
  }

  const saved = data.params ?? {}
  if (!isObject(saved)) throw new PresetError(`${where}: "params" must be an object.`)
  const params = isOlder && effect.upgrade ? effect.upgrade(saved, version) : saved

  return {
    ...createBlock(effect),
    name: optional(data, 'name', 'string', where),
    note: optional(data, 'note', 'string', where),
    enabled: optional(data, 'enabled', 'boolean', where) ?? true,
    params: paramsFromJson(params, effect.params, where),
  }
}

function paramsFromJson(data: Record<string, unknown>, schema: ParamSchema, where: string) {
  for (const name of Object.keys(data)) {
    if (!Object.hasOwn(schema, name)) {
      const known = Object.keys(schema).join(', ') || 'none'
      throw new PresetError(`${where} has no param "${name}". Its params: ${known}.`)
    }
  }
  return Object.fromEntries(
    Object.entries(schema).map(([name, param]) => {
      if (!Object.hasOwn(data, name)) return [name, param.default]
      const value = data[name]
      if (!isValid(param, value)) throw new PresetError(`${where}: "${name}" must be ${expected(param)}.`)
      return [name, value]
    }),
  )
}

function isValid(param: Param, value: unknown): value is ParamValue<Param> {
  switch (param.type) {
    case 'float':
    case 'int':
      return (
        typeof value === 'number' &&
        value >= param.min &&
        value <= param.max &&
        (param.type === 'float' || Number.isInteger(value))
      )
    case 'bool':
      return typeof value === 'boolean'
    case 'color':
      return isColor(value)
    case 'select':
      return param.options.includes(value as string | number)
    case 'palette':
      return isPalette(value)
    case 'gradient':
      return isGradient(value)
    case 'points':
      return false // never in a preset, see withoutPoints()
  }
}

function isPalette(value: unknown): value is Palette {
  return Array.isArray(value) && value.length >= 1 && value.length <= MAX_PALETTE && value.every(isColor)
}

function isGradient(value: unknown): value is Gradient {
  if (!Array.isArray(value) || value.length < MIN_STOPS || value.length > MAX_STOPS) return false
  let last = 0
  return value.every((stop) => {
    if (!isObject(stop) || typeof stop.at !== 'number' || stop.at < last || stop.at > 1) return false
    last = stop.at
    return isColor(stop.color)
  })
}

function isColor(value: unknown): value is RGB {
  return Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === 'number' && v >= 0 && v <= 1)
}

/** Finishes the sentence "… must be". */
function expected(param: Param): string {
  switch (param.type) {
    case 'float':
      return `a number from ${param.min} to ${param.max}`
    case 'int':
      return `a whole number from ${param.min} to ${param.max}`
    case 'bool':
      return 'true or false'
    case 'color':
      return 'three numbers from 0 to 1, like [1, 0.5, 0]'
    case 'select':
      return `one of ${param.options.map((option) => JSON.stringify(option)).join(', ')}`
    case 'palette':
      return `a list of 1 to ${MAX_PALETTE} colors, each three numbers from 0 to 1`
    case 'gradient':
      return `a list of ${MIN_STOPS} to ${MAX_STOPS} colors like { "at": 0.5, "color": [1, 0.5, 0] }, sorted by "at", from 0 to 1`
    case 'points':
      return 'left out, because points belong to one image'
  }
}

interface FieldTypes {
  string: string
  number: number
  boolean: boolean
}

/** Reads a field that may be missing, but must have the right type if it is there. */
function optional<T extends keyof FieldTypes>(
  data: Record<string, unknown>,
  field: string,
  type: T,
  where: string,
): FieldTypes[T] | undefined {
  const value = data[field]
  if (value === undefined) return undefined
  if (typeof value !== type) throw new PresetError(`${where}: "${field}" must be a ${type}.`)
  return value as FieldTypes[T]
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
