import { PanelSection } from './PanelSection'

// The block list. Unlike Photoshop layers, it reads top to bottom: the first
// block gets the source image, and the last block's output is what you see.
export function PipelinePanel() {
  return (
    <PanelSection title="Pipeline">
      <p className="text-sm text-neutral-500">No effects yet. Effects run from top to bottom.</p>
    </PanelSection>
  )
}
