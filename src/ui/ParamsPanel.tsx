import { BayerGrid } from '../dev/BayerGrid'
import { bayerDither } from '../effects/bayerDither'
import { PanelSection } from './PanelSection'
import { Slider } from './Slider'

interface Props {
  strength: number
  onStrengthChange(value: number): void
}

// Controls (sliders and other inputs) for the block selected in the pipeline.
// For now (task 1.8) one hardcoded slider for the one hardcoded effect; task
// 2.12 generates the controls from the block's ParamSchema instead.
export function ParamsPanel({ strength, onStrengthChange }: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-neutral-800">
      <PanelSection title="Settings">
        <Slider label="Dither strength" value={strength} min={0} max={0.5} step={0.01} onChange={onStrengthChange} />
        {/* DEV is the constant `false` in production builds, so the grid isn't shipped. */}
        {import.meta.env.DEV && <BayerGrid size={bayerDither.params.matrix.default} strength={strength} />}
      </PanelSection>
    </div>
  )
}
