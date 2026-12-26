import { describe, expect, it } from 'vitest'
import { exportName } from './exportName'

describe('exportName', () => {
  it('replaces only the last extension', () => {
    expect(exportName('photo.jpg')).toBe('photo-sip.png')
    expect(exportName('my.holiday.photo.webp')).toBe('my.holiday.photo-sip.png')
  })

  it('handles names without a base or an extension', () => {
    expect(exportName('photo')).toBe('photo-sip.png')
    expect(exportName('.png')).toBe('image-sip.png')
  })
})
