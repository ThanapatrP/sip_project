import { describe, expect, it } from 'vitest'
import { colorControl } from '../effects/colorControl'
import { createBlock } from './block'
import { firstPresetFile, presetFileName, presetFromText, presetToText } from './presetFile'

describe('preset files', () => {
  it('can open what it saved', () => {
    const block = { ...createBlock(colorControl), params: { brightness: -0.25 } }
    const { info, blocks } = presetFromText(presetToText({ info: { name: 'Dark' }, blocks: [block] }))
    expect(info.name).toBe('Dark')
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ effect: colorControl, params: { brightness: -0.25 } })
  })

  it('accepts comments and trailing commas, and leaves // inside text alone', () => {
    const { info } = presetFromText(`{
      // made by hand
      "format": 1,
      "note": "see https://example.com", /* a link */
      "blocks": [],
    }`)
    expect(info.note).toBe('see https://example.com')
  })

  it.each([
    ['a missing comma', '{\n  "format": 1\n  "blocks": []\n}', "This file isn't valid JSON. Line 3: comma expected."],
    ['a file that was cut off', '{\n  "format": 1,\n  "blocks": [', /Line 3: close bracket expected/],
    ['an empty file', '', /Line 1: value expected/],
    ['something that is not JSON', 'hello', /Line 1: invalid symbol/],
  ])('points at the line for %s', (_, text, message) => {
    expect(() => presetFromText(text)).toThrow(message)
  })

  it('finds the preset among dropped files by its name', () => {
    const file = (name: string) => new File([], name)
    const [photo, preset, plain] = [file('photo.png'), file('Look.SIP.JSONC'), file('look.json')]
    expect(firstPresetFile([photo, preset, plain])).toBe(preset)
    expect(firstPresetFile([plain])).toBe(plain)
    expect(firstPresetFile([photo, file('json')])).toBeUndefined()
  })

  it('makes a safe file name', () => {
    expect(presetFileName('Tinted halftone')).toBe('Tinted halftone.sip.jsonc')
    expect(presetFileName('black/white: 50%?')).toBe('black-white- 50%-.sip.jsonc')
    expect(presetFileName(undefined)).toBe('preset.sip.jsonc')
    expect(presetFileName('  ')).toBe('preset.sip.jsonc')
  })
})
