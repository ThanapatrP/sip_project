import { describe, expect, it } from 'vitest'
import { undoAction } from './useUndoKeys'

const key = (overrides: Partial<Parameters<typeof undoAction>[0]>) => ({
  key: '',
  code: '',
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
})

describe('undoAction', () => {
  it('matches Cmd/Ctrl+Z for undo and Shift+Z for redo', () => {
    expect(undoAction(key({ key: 'z', code: 'KeyZ', metaKey: true }))).toBe('undo')
    expect(undoAction(key({ key: 'z', code: 'KeyZ', ctrlKey: true }))).toBe('undo')
    expect(undoAction(key({ key: 'Z', code: 'KeyZ', metaKey: true, shiftKey: true }))).toBe('redo')
    expect(undoAction(key({ key: 'Z', code: 'KeyZ', ctrlKey: true, shiftKey: true }))).toBe('redo')
  })

  it('matches Ctrl+Y for Windows redo, not Cmd+Y or Ctrl+Shift+Y', () => {
    expect(undoAction(key({ key: 'y', code: 'KeyY', ctrlKey: true }))).toBe('redo')
    expect(undoAction(key({ key: 'y', code: 'KeyY', metaKey: true }))).toBeNull()
    expect(undoAction(key({ key: 'Y', code: 'KeyY', ctrlKey: true, shiftKey: true }))).toBeNull()
  })

  it('falls back to physical key code on non-Latin keyboard layouts', () => {
    expect(undoAction(key({ key: 'ผ', code: 'KeyZ', metaKey: true }))).toBe('undo')
    expect(undoAction(key({ key: 'ั', code: 'KeyY', ctrlKey: true }))).toBe('redo')
  })

  it('ignores Alt combinations and plain letters', () => {
    expect(undoAction(key({ key: 'z', code: 'KeyZ' }))).toBeNull()
    expect(undoAction(key({ key: 'z', code: 'KeyZ', ctrlKey: true, altKey: true }))).toBeNull()
  })
})
