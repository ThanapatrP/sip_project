import { describe, expect, it } from 'vitest'
import { EFFECTS, findEffect } from '../effects/registry'
import { type Block, createBlock } from './block'
import { type AnyEffect, defineEffect } from './effect'
import { type Preset, presetFromJson, presetToJson } from './preset'

const everyParam: AnyEffect = defineEffect({
  id: 'every-param',
  name: 'Every param',
  version: 2,
  params: {
    size: { type: 'float', label: 'Size', min: 0, max: 1, default: 0.5 },
    colors: { type: 'int', label: 'Colors', min: 2, max: 32, default: 8 },
    invert: { type: 'bool', label: 'Invert', default: false },
    tint: { type: 'color', label: 'Tint', default: [1, 0.5, 0.2] },
    shape: { type: 'select', label: 'Shape', options: ['circle', 4], default: 'circle' },
    inks: { type: 'palette', label: 'Inks', default: [[0, 0, 0]] },
    fade: { type: 'gradient', label: 'Fade', default: [{ at: 0, color: [0, 0, 0] }, { at: 1, color: [1, 1, 1] }] },
  },
  steps: [],
})
const find = (id: string) => [...EFFECTS, everyParam].find((effect) => effect.id === id)

/** Through real JSON text, like a file. */
const roundTrip = (preset: Preset) => presetFromJson(JSON.parse(JSON.stringify(presetToJson(preset))), find)
/** Without the id, which is new every time. */
const content = ({ effect, params, enabled, name, note }: Block) => ({ effect, params, enabled, name, note })

const BLACK_AT = (at: number) => ({ at, color: [0, 0, 0] })
const valid = { type: 'builtin', effect: 'every-param', version: 2 }
const open = (block: unknown) => presetFromJson({ format: 1, blocks: [block] }, find)

describe('presets', () => {
  it('writes the format from context.md', () => {
    const invert = findEffect('invert')!
    const colorControl = findEffect('color-control')!
    const json = presetToJson({
      info: { name: 'Test' },
      blocks: [createBlock(invert), { ...createBlock(colorControl), note: 'off for now', enabled: false }],
    })
    expect(JSON.parse(JSON.stringify(json))).toEqual({
      format: 1,
      name: 'Test',
      blocks: [
        { type: 'builtin', effect: 'invert', version: 1, params: {} },
        {
          type: 'builtin',
          effect: 'color-control',
          version: 1,
          note: 'off for now',
          params: { brightness: 0, contrast: 0, hue: 0, saturation: 0 },
          enabled: false,
        },
      ],
    })
  })

  it('saves a block with points without them, in its place', () => {
    const replace = createBlock(findEffect('replace-colors')!)
    const preset = {
      info: {},
      blocks: [
        createBlock(findEffect('invert')!),
        { ...replace, params: { ...replace.params, tolerance: 0.2, points: [{ x: 0.5, y: 0.5 }] } },
      ],
    }
    expect(presetToJson(preset).blocks[1].params).not.toHaveProperty('points')
    const { blocks } = roundTrip(preset)
    expect(blocks.map((b) => b.effect.id)).toEqual(['invert', 'replace-colors'])
    expect(blocks[1].params).toMatchObject({ tolerance: 0.2, points: [] })
  })

  it('refuses points in a file', () => {
    const block = { type: 'builtin', effect: 'replace-colors', version: 1, params: { points: [{ x: 0, y: 0 }] } }
    expect(() => open(block)).toThrow('"points" must be left out')
  })

  it('gives everything back after saving and opening', () => {
    const preset: Preset = {
      info: { name: 'All of it', note: 'why', seed: 1234 },
      blocks: [
        {
          ...createBlock(everyParam),
          name: 'mine',
          note: 'a note',
          enabled: false,
          params: {
            size: 0.123456789,
            colors: 5,
            invert: true,
            tint: [0, 128 / 255, 1],
            shape: 4,
            inks: [[0, 1, 0.5], [0.2, 0, 1]],
            fade: [{ at: 0.1, color: [1, 0, 0] }, { at: 0.123456789, color: [0, 0.2, 1] }],
          },
        },
        ...EFFECTS.map(createBlock),
      ],
    }
    const opened = roundTrip(preset)
    expect(opened.info).toEqual(preset.info)
    expect(opened.blocks.map(content)).toEqual(preset.blocks.map(content))
  })

  it('keeps the old look of a dither saved before it could use the colors of the image', () => {
    const old = { type: 'builtin', effect: 'bayer-dither', version: 1, params: { strength: 0.3, matrix: 8 } }
    const { blocks } = presetFromJson({ format: 1, blocks: [old] })
    expect(blocks[0].params).toMatchObject({ strength: 0.3, matrix: 8, paletteFrom: 'built-in', builtIn: 'pico-8', cell: 0.0005 })
    // Saved again, it is a normal preset of the new version.
    expect(presetToJson({ info: {}, blocks }).blocks[0]).toMatchObject({ version: 2, params: { builtIn: 'pico-8' } })
  })

  it('checks the params of an old version too', () => {
    const old = { type: 'builtin', effect: 'bayer-dither', version: 1 }
    const open = (block: object) => () => presetFromJson({ format: 1, blocks: [block] })
    expect(open({ ...old, params: { strenght: 0.3 } })).toThrow(/no param "strenght"/)
    expect(open({ ...old, params: 'none' })).toThrow(/"params" must be an object/)
    expect(open({ ...old, version: 0 })).toThrow(/"version" is 0/)
  })

  it('fills in what is optional', () => {
    const [block] = open(valid).blocks
    expect(block).toMatchObject({
      enabled: true,
      params: { size: 0.5, colors: 8, invert: false, tint: [1, 0.5, 0.2], shape: 'circle' },
    })
    expect(open({ ...valid, params: { size: 1 } }).blocks[0].params).toMatchObject({ size: 1, colors: 8 })
  })

  it('keeps a gradient, also with two colors at the same place', () => {
    const fade = [BLACK_AT(0), BLACK_AT(0.5), { at: 0.5, color: [1, 0.5, 0] }]
    expect(roundTrip(open({ ...valid, params: { fade } })).blocks[0].params.fade).toEqual(fade)
  })

  it('accepts a preset without blocks', () => {
    expect(presetFromJson({ format: 1, blocks: [] }).blocks).toEqual([])
  })

  it.each([
    ['null', null, /isn't a SIP preset/],
    ['a list', [], /isn't a SIP preset/],
    ['some other JSON file', { name: 'package', version: '1.0.0' }, /isn't a SIP preset/],
    ['a newer format', { format: 2, blocks: [] }, /newer version of SIP/],
    ['a format that never existed', { format: '1', blocks: [] }, /Unknown preset format "1"/],
    ['a name of the wrong type', { format: 1, name: 5, blocks: [] }, /The preset: "name" must be a string/],
  ])('rejects %s', (_, data, message) => {
    expect(() => presetFromJson(data)).toThrow(message)
  })

  it.each([
    ['a block that is not an object', 'invert', /Block 1 must be an object/],
    ['a custom block, for now', { type: 'custom', source: '' }, /Block 1 is a custom shader block/],
    ['an unknown type', { ...valid, type: 'magic' }, /Block 1: "type" must be "builtin"/],
    ['a missing effect', { type: 'builtin', version: 1 }, /"effect" must be the id/],
    ['an unknown effect', { ...valid, effect: 'sparkle' }, /no effect "sparkle"/],
    ['another version', { ...valid, version: 3 }, /Block 1 \(every-param\): "version" is 3.*needs 2/],
    ['a missing version', { type: 'builtin', effect: 'every-param' }, /"version" is missing/],
    ['a wrong enabled', { ...valid, enabled: 'no' }, /"enabled" must be a boolean/],
    ['a misspelled param', { ...valid, params: { sise: 1 } }, /has no param "sise". Its params: size, colors/],
    ['a param named like an object method', { ...valid, params: { toString: 1 } }, /has no param "toString"/],
    ['a float out of range', { ...valid, params: { size: 1.5 } }, /"size" must be a number from 0 to 1/],
    ['a float as text', { ...valid, params: { size: '0.5' } }, /"size" must be a number/],
    ['a fraction for an int', { ...valid, params: { colors: 2.5 } }, /"colors" must be a whole number from 2 to 32/],
    ['a wrong bool', { ...valid, params: { invert: 1 } }, /"invert" must be true or false/],
    ['a hex color', { ...valid, params: { tint: '#ff0000' } }, /"tint" must be three numbers/],
    ['a color channel over 1', { ...valid, params: { tint: [255, 0, 0] } }, /"tint" must be three numbers/],
    ['an unknown option', { ...valid, params: { shape: 'star' } }, /"shape" must be one of "circle", 4/],
    ['a palette without colors', { ...valid, params: { inks: [] } }, /"inks" must be a list of 1 to 32 colors/],
    ['too many colors', { ...valid, params: { inks: Array(33).fill([0, 0, 0]) } }, /"inks" must be a list/],
    ['a gradient with one color', { ...valid, params: { fade: [BLACK_AT(0)] } }, /"fade" must be a list of 2 to 8 colors/],
    ['a gradient with too many colors', { ...valid, params: { fade: Array(9).fill(BLACK_AT(0)) } }, /"fade" must be a list/],
    ['an unsorted gradient', { ...valid, params: { fade: [BLACK_AT(0.6), BLACK_AT(0.5)] } }, /sorted by "at"/],
    ['a gradient beyond 1', { ...valid, params: { fade: [BLACK_AT(0), BLACK_AT(1.1)] } }, /"fade" must be a list/],
    ['a gradient color without a place', { ...valid, params: { fade: [BLACK_AT(0), { color: [0, 0, 0] }] } }, /"fade" must be a list/],
    ['a palette with a hex color', { ...valid, params: { inks: [[0, 0, 0], '#fff'] } }, /"inks" must be a list/],
  ])('rejects %s', (_, block, message) => {
    expect(() => open(block)).toThrow(message)
  })

  it('says which block is wrong', () => {
    expect(() => presetFromJson({ format: 1, blocks: [valid, valid, { ...valid, params: 3 }] }, find)).toThrow(
      'Block 3 (every-param): "params" must be an object.',
    )
  })
})
