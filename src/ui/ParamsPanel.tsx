import { BayerGrid } from '../dev/BayerGrid'
import { bayerDither } from '../effects/bayerDither'
import { usePipeline } from '../pipeline/store'
import { PanelSection } from './PanelSection'
import { Slider } from './Slider'

// Controls (sliders and other inputs) for the block selected in the pipeline.
// For now one hardcoded slider for the dither block; task 2.12 generates the
// controls from the block's ParamSchema instead.
export function ParamsPanel() {
  const block = usePipeline((s) => s.blocks.find((b) => b.id === s.selectedId))
  const setParam = usePipeline((s) => s.setParam)
  if (block?.effect !== bayerDither) return <div className="flex-1 border-t border-neutral-800" />
  const strength = block.params.strength as number

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-neutral-800">
      <PanelSection title="Settings">
        <Slider
          label="Dither strength"
          value={strength}
          min={0}
          max={0.5}
          step={0.01}
          onChange={(value) => setParam(block.id, 'strength', value)}
        />
        {/* DEV is the constant `false` in production builds, so the grid isn't shipped. */}
        {import.meta.env.DEV && <BayerGrid size={bayerDither.params.matrix.default} strength={strength} />}
      </PanelSection>
    </div>
  )
}
