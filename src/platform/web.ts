import type { FileDropHandlers, Platform } from './index'

// The input of the file picker that is open now. Only here to keep it alive: it
// isn't on the page, so if nothing refers to it, the browser can clean it up
// while the picker is still open, and the picked file would never arrive.
let openInput: HTMLInputElement | null = null

function pickFile(accept: readonly string[]): Promise<File | null> {
  return new Promise((resolve) => {
    // A hidden <input type="file"> that is never added to the page; click()
    // still opens the picker as long as this runs inside a user click.
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept.join(',')
    const finish = (file: File | null) => {
      if (openInput === input) openInput = null
      resolve(file)
    }
    input.addEventListener('change', () => finish(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => finish(null), { once: true })
    openInput = input
    input.click()
  })
}

async function saveFile(data: Blob, suggestedName: string): Promise<void> {
  // The web has no plain "save this" call that works in every browser. The
  // usual way: give the data a temporary URL and click a link that downloads it.
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = suggestedName
  link.click()
  // The URL keeps the data in memory until it is revoked. Wait a little, so
  // the browser has surely started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function onFileDrop({ onDrop, onDragChange }: FileDropHandlers): () => void {
  // dragenter/dragleave fire again for every child element the pointer
  // crosses, so a plain "entered / left" flag flickers. Counting enters minus
  // leaves gives 0 only when the drag has really left the window.
  let depth = 0

  // Ignore drags of text or links from other pages; only react to files.
  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false

  const enter = (e: DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    if (depth++ === 0) onDragChange(true)
  }
  const over = (e: DragEvent) => {
    if (!hasFiles(e)) return
    // An element under the pointer takes the file itself (see platform/index.ts).
    onDragChange(!e.defaultPrevented)
    // Without preventDefault here the browser refuses the drop, and on drop
    // it would navigate away to show the file itself.
    e.preventDefault()
    e.dataTransfer!.dropEffect = 'copy'
  }
  const leave = (e: DragEvent) => {
    if (!hasFiles(e)) return
    depth = Math.max(0, depth - 1)
    if (depth === 0) onDragChange(false)
  }
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return
    const isTaken = e.defaultPrevented
    e.preventDefault()
    depth = 0
    onDragChange(false)
    if (!isTaken) onDrop([...e.dataTransfer!.files])
  }

  window.addEventListener('dragenter', enter)
  window.addEventListener('dragover', over)
  window.addEventListener('dragleave', leave)
  window.addEventListener('drop', drop)
  return () => {
    window.removeEventListener('dragenter', enter)
    window.removeEventListener('dragover', over)
    window.removeEventListener('dragleave', leave)
    window.removeEventListener('drop', drop)
  }
}

export const webPlatform: Platform = { pickFile, saveFile, onFileDrop }
