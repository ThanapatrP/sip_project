import { useEffect } from 'react'
import { usePipeline } from '../pipeline/store'

/** Key presses closer together than this count as one edit. */
const PAUSE_MS = 500

/** Fields where the keyboard types text, and so where the browser's own undo applies. */
function isTyping(target: EventTarget | null) {
  if (target instanceof HTMLInputElement) return !['range', 'checkbox', 'color'].includes(target.type)
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)
}

// By the letter, so it is right on layouts that move the Z, like the German one.
// On layouts without Latin letters, like the Thai one, by the key's position.
const isZ = (e: KeyboardEvent) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'z' : e.code === 'KeyZ')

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
      if ((e.metaKey || e.ctrlKey) && !e.altKey && isZ(e)) {
        e.preventDefault()
        const { undo, redo } = usePipeline.getState()
        if (e.shiftKey) redo()
        else undo()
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
