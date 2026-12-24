import { PanelSection } from './PanelSection'

// Controls (sliders and other inputs) for the block selected in the pipeline.
export function ParamsPanel() {
  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-neutral-800">
      <PanelSection title="Settings">
        <p className="text-sm text-neutral-500">Select an effect to edit its settings.</p>
      </PanelSection>
    </div>
  )
}
