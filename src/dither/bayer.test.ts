import { describe, expect, it } from 'vitest'
import { bayerMatrix, bayerThresholds } from './bayer'

describe('bayerMatrix', () => {
  it('builds the 2×2 and 4×4 matrices', () => {
    expect(bayerMatrix(2)).toEqual([0, 2, 3, 1])
    expect(bayerMatrix(4)).toEqual([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5])
  })

  it('uses every value 0 … n²−1 exactly once', () => {
    expect([...bayerMatrix(8)].sort((a, b) => a - b)).toEqual([...Array(64).keys()])
  })

  it('rejects sizes that are not powers of 2', () => {
    expect(() => bayerMatrix(3)).toThrow()
  })
})

describe('bayerThresholds', () => {
  it('stays inside −0.5 … 0.5 and averages to 0', () => {
    const t = bayerThresholds(4)
    expect(Math.min(...t)).toBeGreaterThan(-0.5)
    expect(Math.max(...t)).toBeLessThan(0.5)
    expect(t.reduce((a, b) => a + b) / t.length).toBeCloseTo(0)
  })
})
