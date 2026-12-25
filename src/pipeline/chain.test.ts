import { describe, expect, it } from 'vitest'
import { invert } from '../effects/invert'
import { type Block, createBlock } from './block'
import { BlockChain, type ChainHost } from './chain'

// Images are just objects with a text that shows which blocks made them:
// "src>a>b" went through block a, then block b.
interface FakeImage {
  readonly text: string
}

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
    expect([...live]).toEqual([good])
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
})
