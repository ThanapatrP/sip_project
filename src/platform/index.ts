// Everything platform-specific (opening/saving files, OS drag-and-drop) goes
// through this module, so the rest of the app never knows whether it runs in
// a browser or in the Tauri desktop app (see context.md → Tech stack).
//
// Only the web version exists for now. The desktop version will need its own
// drop handling: as far as I know, Tauri catches file drops itself by default
// (`dragDropEnabled`), so the browser's drop events may not fire there.
// Check this when building the Windows app.

import { webPlatform } from './web'

export interface FileDropHandlers {
  /** Files were dropped anywhere on the window. */
  onDrop(files: File[]): void
  /** `true` while files are dragged over the window, `false` when they leave or drop. */
  onDragChange(isOver: boolean): void
}

export interface Platform {
  /** Shows the system file picker. Resolves to `null` if the user cancels. */
  pickFile(accept: readonly string[]): Promise<File | null>
  /** Saves `data` as a file. The web version puts it in the browser's downloads. */
  saveFile(data: Blob, suggestedName: string): Promise<void>
  /**
   * Starts listening for files dropped on the window. Returns a function that stops listening.
   *
   * An element that takes files itself, such as the palette setting, calls
   * preventDefault() on `dragover` and `drop`. The handlers here then leave that drag alone.
   */
  onFileDrop(handlers: FileDropHandlers): () => void
}

export const platform: Platform = webPlatform
