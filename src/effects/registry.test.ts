import { describe, expect, it } from 'vitest'
import { MAX_STOPS, MIN_STOPS } from '../color/gradient'
import { WHOLE_IMAGE } from '../pipeline/frame'
import { defaultParams, isShown } from '../pipeline/params'
import { EFFECTS, findEffect } from './registry'

const SIZE = { width: 200, height: 100 }
const SAMPLE = { width: 2, height: 1, data: Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 90, 255) }

describe('effect registry', () => {
  it('has no two effects with the same id', () => {
    const ids = EFFECTS.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('finds effects by id', () => {
    for (const effect of EFFECTS) expect(findEffect(effect.id)).toBe(effect)
    expect(findEffect('no-such-effect')).toBeUndefined()
  })
})

// Mistakes TypeScript can't catch, checked for every effect, so a new one is
// covered as soon as it is in the list.
describe.each(EFFECTS.map((effect) => [effect.id, effect] as const))('%s', (_id, effect) => {
  it('has an id that suits a preset file, a version and at least one step', () => {
    expect(effect.id).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
    expect(Number.isInteger(effect.version) && effect.version >= 1).toBe(true)
    expect(effect.steps.length).toBeGreaterThan(0)
    // Presets saved with an older version must keep working.
    if (effect.version > 1) expect(effect.upgrade).toBeDefined()
  })

  it('has defaults its own controls could produce', () => {
    for (const param of Object.values(effect.params)) {
      if (param.type === 'select') {
        expect(param.options).toContain(param.default)
        for (const option of Object.keys(param.optionLabels ?? {})) expect(param.options.map(String)).toContain(option)
      } else if (param.type === 'float' || param.type === 'int') {
        expect(param.min).toBeLessThan(param.max)
        expect(param.default).toBeGreaterThanOrEqual(param.min)
        expect(param.default).toBeLessThanOrEqual(param.max)
        if (param.type === 'int') expect(Number.isInteger(param.default)).toBe(true)
      } else if (param.type === 'color' || param.type === 'palette') {
        const colors = param.type === 'color' ? [param.default] : param.default
        expect(colors.length).toBeGreaterThan(0)
        for (const channel of colors.flat()) {
          expect(channel).toBeGreaterThanOrEqual(0)
          expect(channel).toBeLessThanOrEqual(1)
        }
      } else if (param.type === 'gradient') {
        const { length } = param.default
        expect(length >= MIN_STOPS && length <= MAX_STOPS).toBe(true)
        const places = param.default.map(({ at }) => at)
        expect(places).toEqual(places.toSorted((a, b) => a - b))
        for (const v of param.default.flatMap(({ at, color }) => [at, ...color])) expect(v >= 0 && v <= 1).toBe(true)
      }
    }
  })

  it('only skips itself if that is on purpose', () => {
    // An idle block does nothing, so a new block may only be idle if it waits for points.
    const params = defaultParams(effect.params)
    const waits = Object.values(effect.params).some((param) => param.type === 'points' && isShown(param, params))
    expect(effect.isIdle?.(params) ?? false).toBe(waits)
  })

  it('only hides params behind values that exist', () => {
    for (const param of Object.values(effect.params)) {
      for (const [name, value] of Object.entries(param.showIf ?? {})) {
        const other = effect.params[name]
        expect(other).toBeDefined()
        for (const each of [value].flat()) {
          if (other.type === 'select') expect(other.options).toContain(each)
          else expect(typeof each).toBe(typeof other.default)
        }
      }
    }
  })

  it('only asks for sizes the engine allows', async () => {
    const params = defaultParams(effect.params)
    const analysis = await effect.analyze?.(SAMPLE, params, {})
    const inputs = [
      { width: 1, height: 1 },
      { width: 2048, height: 1 },
      { width: 1734, height: 2048 },
      { width: 2048, height: 2048 },
    ]
    for (const step of effect.steps) {
      if (step.kind !== 'gpu' || !step.pass.size) continue
      for (const input of inputs) {
        const size = step.pass.size({ params, analysis, input, blockInput: input })
        for (const side of [size.width, size.height]) {
          expect(Number.isInteger(side)).toBe(true)
          expect(side).toBeGreaterThanOrEqual(1)
          expect(side).toBeLessThanOrEqual(2048)
        }
      }
    }
  })

  it('lists every param that its analyze() looks at', async () => {
    const { analyze, analyzeParams } = effect
    if (!analyze || !analyzeParams) return
    // If one were missing, changing it would do nothing until something else changes too.
    const read = new Set<string | symbol>()
    const params = new Proxy(defaultParams(effect.params), {
      get(target, name) {
        read.add(name)
        return Reflect.get(target, name)
      },
    })
    await analyze(SAMPLE, params, {})
    for (const name of read) expect(analyzeParams).toContain(name)
  })

  it('lists every param that a CPU step looks at', () => {
    for (const step of effect.steps) {
      if (step.kind !== 'cpu' || !step.uses) continue
      const read = new Set<string | symbol>()
      const params = new Proxy(defaultParams(effect.params), {
        get(target, name) {
          read.add(name)
          return Reflect.get(target, name)
        },
      })
      // There are no Workers here, so the run itself fails, after reading its params.
      const image = { width: 1, height: 1, data: new Uint8ClampedArray(4) }
      void step.run(image, { params, analysis: undefined, region: WHOLE_IMAGE }).catch(() => {})
      expect([...read].sort()).toEqual([...step.uses].sort())
    }
  })

  it('only sets uniforms that its shader declares', async () => {
    const params = defaultParams(effect.params)
    const analysis = await effect.analyze?.(SAMPLE, params, {})
    for (const step of effect.steps) {
      if (step.kind !== 'gpu') continue
      const { fragment, uniforms } = step.pass
      const values = uniforms({ params, analysis, input: SIZE, blockInput: SIZE, ...SIZE })
      for (const name of Object.keys(values)) {
        expect(fragment).toMatch(new RegExp(`\\buniform\\s+\\w+\\s+${name}\\b`))
      }
    }
  })
})
