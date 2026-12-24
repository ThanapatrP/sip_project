// The canvas area. Empty for now: 1.2 adds opening an image, 1.3+ the WebGL canvas.
export function PreviewArea() {
  return (
    <div className="flex h-full items-center justify-center">
      <p className="text-sm text-neutral-500">No image open</p>
    </div>
  )
}
