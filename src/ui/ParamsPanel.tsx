import { BayerGrid } from '../dev/BayerGrid'
import { bayerDither } from '../effects/bayerDither'
import { usePipeline } from '../pipeline/store'
import { PanelSection } from './PanelSection'
import { ParamControl } from './ParamControl'

// The settings of the block selected in the pipeline, one control per param.
export function ParamsPanel() {
  const block = usePipeline((s) => s.blocks.find((b) => b.id === s.selectedId))
  const setParam = usePipeline((s) => s.setParam)
  const params = Object.entries(block?.effect.params ?? {})

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-neutral-800">
      <PanelSection title={block ? `${block.name ?? block.effect.name} settings` : 'Settings'}>
        {block && params.length > 0 ? (
          // The key gives every block its own controls, so nothing carries
          // over (a slider being dragged, focus) when another one is selected.
          <div key={block.id} className="flex flex-col gap-4">
            {params.map(([name, param]) => (
              <ParamControl
                key={name}
                param={param}
                value={block.params[name]}
                onChange={(value) => setParam(block.id, name, value)}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-neutral-500">
            {block ? 'This effect has no settings.' : 'Add an effect to see its settings here.'}
          </p>
        )}
        {/* DEV is the constant `false` in production builds, so the grid isn't shipped. */}
        {import.meta.env.DEV && block?.effect === bayerDither && (
          <BayerGrid size={block.params.matrix as number} strength={block.params.strength as number} />
        )}
      </PanelSection>
    </div>
  )
}
