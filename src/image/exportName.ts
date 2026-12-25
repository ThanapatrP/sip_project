/** File name for a saved result: "photo.jpg" → "photo-sip.png", so it never looks like the original. */
export function exportName(sourceName: string): string {
  const base = sourceName.replace(/\.[^.]*$/, '')
  return `${base || 'image'}-sip.png`
}
