import { describe, expect, it } from 'vitest'
import { TargetPool } from './targetPool'

function setup(maxFree = 2) {
  const live = new Set<{ width: number; height: number }>()
  let created = 0
  const pool = new TargetPool({
    create(width: number, height: number) {
      const target = { width, height }
      live.add(target)
      created++
      return target
    },
    destroy: (target) => live.delete(target),
    maxFree,
  })
  return { pool, live, created: () => created }
}

describe('TargetPool', () => {
  it('hands a released target out again', () => {
    const { pool, created } = setup()
    const first = pool.acquire(10, 20)
    pool.release(first)
    expect(pool.acquire(10, 20)).toBe(first)
    expect(created()).toBe(1)
  })

  it('never hands out a target that is still in use', () => {
    const { pool } = setup()
    expect(pool.acquire(10, 20)).not.toBe(pool.acquire(10, 20))
  })

  it('only reuses an exact size match', () => {
    const { pool } = setup()
    pool.release(pool.acquire(10, 20))
    expect(pool.acquire(20, 10)).toEqual({ width: 20, height: 10 })
  })

  it('keeps at most maxFree unused targets, dropping the longest unused', () => {
    const { pool, live } = setup(2)
    const [a, b, c] = [pool.acquire(1, 1), pool.acquire(2, 2), pool.acquire(3, 3)]
    pool.release(a)
    pool.release(b)
    pool.release(c)
    expect([...live]).toEqual([b, c])
  })

  it('clear() destroys unused targets, not the ones in use', () => {
    const { pool, live } = setup()
    const used = pool.acquire(1, 1)
    pool.release(pool.acquire(2, 2))
    pool.clear()
    expect([...live]).toEqual([used])
  })
})
