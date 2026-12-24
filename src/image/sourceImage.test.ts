import { describe, expect, it } from 'vitest'
import { firstImageFile, workingSize } from './sourceImage'

const file = (name: string, type: string) => new File([], name, { type })

describe('firstImageFile', () => {
  it('returns the first supported image', () => {
    const files = [file('notes.txt', 'text/plain'), file('a.png', 'image/png'), file('b.jpg', 'image/jpeg')]
    expect(firstImageFile(files)?.name).toBe('a.png')
  })

  it('skips image types Chrome cannot decode', () => {
    expect(firstImageFile([file('photo.heic', 'image/heic')])).toBeUndefined()
  })

  it('returns undefined for no files', () => {
    expect(firstImageFile([])).toBeUndefined()
  })
})

describe('workingSize', () => {
  it('shrinks the longest side to the limit and keeps the aspect ratio', () => {
    expect(workingSize(6000, 4000)).toEqual({ width: 2048, height: 1365 })
    expect(workingSize(3000, 6000)).toEqual({ width: 1024, height: 2048 })
  })

  it('leaves images at or below the limit alone', () => {
    expect(workingSize(2048, 1000)).toEqual({ width: 2048, height: 1000 })
    expect(workingSize(640, 480)).toEqual({ width: 640, height: 480 })
  })

  it('never returns a zero-pixel side for very thin images', () => {
    expect(workingSize(100_000, 10)).toEqual({ width: 2048, height: 1 })
  })
})
