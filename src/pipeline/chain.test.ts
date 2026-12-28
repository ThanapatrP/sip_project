import { describe, expect, it } from 'vitest'
import { invert } from '../effects/invert'
import { type Block, createBlock } from './block'
import { BlockChain, type ChainHost } from './chain'

// Images are just objects with a text that shows which blocks made them:
// "src>a>b" went through block a, then block b.
interface FakeImage {
  readonly text: string
}

// Every call makes a new params object, like an edit does, so the cache sees two
// calls as different blocks even if the id is the same.
const block = (id: string, enabled = true): Block => ({ ...createBlock(invert), id, enabled })

/** A host that records what happens. Blocks named in `slow` wait until `finish(name)`. */
function fakeHost(slow: string[] = []) {
  const waiting = new Map<string, () => void>()
  const live = new Set<FakeImage>()
  const ran: string[] = []
  const host: ChainHost<FakeImage> = {
    async run({ id }, input, isCurrent) {
      ran.push(id)
      if (id === 'broken') throw new Error('broken block')
      if (slow.includes(id)) {
        await new Promise<void>((resolve) => waiting.set(id, resolve))
        if (!isCurrent()) return null
      }
      const output = { text: `${input.text}>${id}` }
      live.add(output)
      return output
    },
    release(image) {
      // Also catches freeing the source, or the same image twice.
      if (!live.delete(image)) throw new Error(`Released an image that isn't live: ${image.text}`)
    },
  }
  return { host, live, ran, finish: (id: string) => waiting.get(id)!() }
}

const source: FakeImage = { text: 'src' }

describe('BlockChain', () => {
  it("runs blocks top to bottom, each on the previous one's output", async () => {
    const chain = new BlockChain(fakeHost().host)
    expect(await chain.run(source, [block('a'), block('b'), block('c')])).toEqual({ text: 'src>a>b>c' })
  })

  it('returns the source itself when there is nothing to run', async () => {
    const chain = new BlockChain(fakeHost().host)
    expect(await chain.run(source, [])).toBe(source)
    expect(await chain.run(source, [block('a', false)])).toBe(source)
  })

  it('skips blocks that are off', async () => {
    const chain = new BlockChain(fakeHost().host)
    expect(await chain.run(source, [block('a'), block('b', false), block('c')])).toEqual({ text: 'src>a>c' })
  })

  it('skips blocks that would change nothing', async () => {
    const idle = { ...block('b'), effect: { ...invert, isIdle: () => true } }
    const chain = new BlockChain(fakeHost().host)
    expect(await chain.run(source, [block('a'), idle, block('c')])).toEqual({ text: 'src>a>c' })
  })

  it('discards an outdated run, even when it finishes last', async () => {
    const { host, live, finish } = fakeHost(['slow'])
    const chain = new BlockChain(host)
    const old = chain.run(source, [block('slow')])
    const newer = await chain.run(source, [block('a')])
    finish('slow')
    expect(await old).toBeNull()
    expect([...live]).toEqual([newer])
  })

  it('stops an outdated run before its next block', async () => {
    const { host, ran, finish } = fakeHost(['slow'])
    const chain = new BlockChain(host)
    const old = chain.run(source, [block('slow'), block('never')])
    await chain.run(source, [])
    finish('slow')
    await old
    expect(ran).toEqual(['slow'])
  })

  it('passes on the error of a failing block and keeps the last result', async () => {
    const { host, live } = fakeHost()
    const chain = new BlockChain(host)
    const good = await chain.run(source, [block('a')])
    await expect(chain.run(source, [block('b'), block('broken')])).rejects.toThrow('broken block')
    expect(live).toContain(good)
  })

  it('frees everything on reset, and stops the current run', async () => {
    const { host, live, finish } = fakeHost(['slow'])
    const chain = new BlockChain(host)
    await chain.run(source, [block('a'), block('b')])
    const running = chain.run(source, [block('slow')])
    chain.reset()
    finish('slow')
    expect(await running).toBeNull()
    expect(live.size).toBe(0)
  })

  describe('cache', () => {
    const [a, b, c] = [block('a'), block('b'), block('c')]

    it('runs nothing when nothing changed', async () => {
      const { host, ran } = fakeHost()
      const chain = new BlockChain(host)
      const first = await chain.run(source, [a, b, c])
      expect(await chain.run(source, [a, b, c])).toBe(first)
      expect(ran).toEqual(['a', 'b', 'c'])
    })

    it.each([
      { change: 'editing the last block', next: [a, b, block('c2')], runs: ['c2'] },
      { change: 'editing the middle block', next: [a, block('b2'), c], runs: ['b2', 'c'] },
      { change: 'editing the first block', next: [block('a2'), b, c], runs: ['a2', 'b', 'c'] },
      { change: 'adding a block at the end', next: [a, b, c, block('d')], runs: ['d'] },
      { change: 'removing the last block', next: [a, b], runs: [] },
      { change: 'removing the middle block', next: [a, c], runs: ['c'] },
      { change: 'turning the middle block off', next: [a, { ...b, enabled: false }, c], runs: ['c'] },
      { change: 'swapping the last two', next: [a, c, b], runs: ['c', 'b'] },
      { change: 'removing everything', next: [], runs: [] },
    ])('$change re-runs only $runs', async ({ next, runs }) => {
      const { host, live, ran } = fakeHost()
      const chain = new BlockChain(host)
      await chain.run(source, [a, b, c])
      ran.length = 0

      const result = await chain.run(source, next)
      expect(ran).toEqual(runs)
      const names = next.filter((x) => x.enabled).map((x) => x.id)
      expect(result!.text).toBe(['src', ...names].join('>'))
      // One image per block that is on, and nothing left over from before.
      expect(live.size).toBe(names.length)
    })

    it('starts over for another source image', async () => {
      const { host, live } = fakeHost()
      const chain = new BlockChain(host)
      await chain.run(source, [a, b])
      expect(await chain.run({ text: 'other' }, [a, b])).toEqual({ text: 'other>a>b' })
      expect(live.size).toBe(2)
    })

    it('keeps the last result alive while a new run is waiting', async () => {
      const { host, live, finish } = fakeHost(['slow'])
      const chain = new BlockChain(host)
      const shown = await chain.run(source, [a, b])
      const running = chain.run(source, [block('slow')])
      expect(live).toContain(shown)
      finish('slow')
      const next = await running
      expect([...live]).toEqual([next])
    })

    it('keeps the blocks before a failing one', async () => {
      const { host, ran } = fakeHost()
      const chain = new BlockChain(host)
      await expect(chain.run(source, [a, block('broken')])).rejects.toThrow()
      ran.length = 0
      await chain.run(source, [a, b])
      expect(ran).toEqual(['b'])
    })

    it('stays correct when many runs overlap', async () => {
      const { host, live, finish } = fakeHost(['slow'])
      const chain = new BlockChain(host)
      const slow = block('slow')
      const outdated = chain.run(source, [a, slow, b])
      await Promise.resolve() // lets it get past a, into slow
      const result = await chain.run(source, [a, c])
      finish('slow')
      expect(await outdated).toBeNull()
      expect(result).toEqual({ text: 'src>a>c' })
      expect(live.size).toBe(2)
      expect(await chain.run(source, [a, c])).toBe(result)
    })
  })
})
