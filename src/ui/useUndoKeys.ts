import { useEffect } from 'react'
import { usePipeline } from '../pipeline/store'

/** Key presses closer together than this count as one edit. */
const PAUSE_MS = 500

/** Fields where the keyboard types text, and so where the browser's own undo applies. */
function isTyping(target: EventTarget | null) {
  if (target instanceof HTMLInputElement) return !['range', 'checkbox', 'color'].includes(target.type)
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)
}

// By the letter, so it is right on layouts that move the Z/Y, like the German one.
// On layouts without Latin letters, like the Thai one, by the key's position.
const isKey = (e: Pick<KeyboardEvent, 'key' | 'code'>, letter: string, code: string) =>
  /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === letter : e.code === code

/** Which history action a key press asks for, if any (Cmd/Ctrl+Z, Shift+Z, or Ctrl+Y). */
export function undoAction(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>,
): 'undo' | 'redo' | null {
  if (e.altKey) return null
  if ((e.metaKey || e.ctrlKey) && isKey(e, 'z', 'KeyZ')) return e.shiftKey ? 'redo' : 'undo'
  // Standard Windows redo shortcut.
  if (e.ctrlKey && !e.metaKey && !e.shiftKey && isKey(e, 'y', 'KeyY')) return 'redo'
  return null
}

// The keyboard shortcuts for undo and redo, and what counts as one step.
//
// The store joins changes of the same setting into one step until endEdit() is
// called. That happens when something new *starts*, not when a drag ends: a
// press, a dropped file, or a key after a short pause. So a whole slider drag is
// one step, and so is a typed number or a visit to the color picker.
export function useUndoKeys() {
  useEffect(() => {
    let lastKeyAt = -Infinity
    const endEdit = () => {
      lastKeyAt = -Infinity
      usePipeline.getState().endEdit()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) {
        if (e.key === 'Enter' || e.key === 'Tab') endEdit()
        return
      }
      const action = undoAction(e)
      if (action) {
        e.preventDefault()
        usePipeline.getState()[action]()
        return
      }
      // A key that is held down repeats, and stays one edit.
      if (!e.repeat && e.timeStamp - lastKeyAt > PAUSE_MS) endEdit()
      lastKeyAt = e.timeStamp
    }

    // Capture: these run before the control itself changes anything.
    window.addEventListener('pointerdown', endEdit, true)
    window.addEventListener('drop', endEdit, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', endEdit, true)
      window.removeEventListener('drop', endEdit, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])
}
