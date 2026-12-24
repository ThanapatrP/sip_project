import { describe, expect, it } from 'vitest'
import { firstImageFile } from './sourceImage'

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
