import type { KeyboardEvent } from 'react'

const STYLE =
  'shrink-0 rounded-md px-3 py-1.5 text-sm text-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-400 disabled:bg-neutral-800/50 disabled:text-neutral-600'

interface ButtonProps {
  onClick(): void
  title?: string
  disabled?: boolean
  /** For a button that shows and hides something: whether that is visible now. */
  expanded?: boolean
  children: string
}

export function Button({ onClick, title, disabled, expanded, children }: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      aria-expanded={expanded}
      className={`${STYLE} bg-neutral-800 hover:bg-neutral-700`}
    >
      {children}
    </button>
  )
}

interface HoldButtonProps {
  isHeld: boolean
  onHeldChange(isHeld: boolean): void
  title?: string
  disabled?: boolean
  children: string
}

// A button that is on only while it is held down, with the mouse, a finger, or
// Space/Enter. The risk with "hold" is missing the release and getting stuck
// on, so every way a hold can end turns it off:
//  - Pointer capture sends the button all events until release, even when the
//    pointer has left it. Losing the capture covers release and cancel alike.
//  - Blur covers switching windows or tabs while a key is down: the keyup then
//    goes somewhere else.
export function HoldButton({ isHeld, onHeldChange, title, disabled, children }: HoldButtonProps) {
  const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'

  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      aria-pressed={isHeld}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        onHeldChange(true)
      }}
      onLostPointerCapture={() => onHeldChange(false)}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return
        // Stops Space from scrolling and prevents firing a duplicate click on release.
        e.preventDefault()
        onHeldChange(true)
      }}
      onKeyUp={(e) => {
        if (!isHoldKey(e)) return
        e.preventDefault()
        onHeldChange(false)
      }}
      onBlur={() => onHeldChange(false)}
      // On touch screens a long press would open a menu or select the label.
      onContextMenu={(e) => e.preventDefault()}
      className={`${STYLE} touch-none select-none ${isHeld ? 'bg-neutral-600' : 'bg-neutral-800 hover:bg-neutral-700'}`}
    >
      {children}
    </button>
  )
}
