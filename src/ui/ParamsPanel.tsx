import type { ReactNode } from 'react'
import { BayerGrid } from '../dev/BayerGrid'
import { bayerDither } from '../effects/bayerDither'
import { isShown } from '../pipeline/params'
import { usePipeline } from '../pipeline/store'
import { PanelSection } from './PanelSection'
import { PaletteRow } from './PaletteRow'
import { ParamControl } from './ParamControl'

interface Props {
  /** Shown at the right end of the title row, e.g. a button. */
  action?: ReactNode
}

// The settings of the block selected in the pipeline, one control per param.
export function ParamsPanel({ action }: Props) {
  const block = usePipeline((s) => s.blocks.find((b) => b.id === s.selectedId))
  const setParam = usePipeline((s) => s.setParam)
  const isLimited = usePipeline((s) => s.selectedId !== null && s.limitedBlocks.includes(s.selectedId))
  const palette = usePipeline((s) => (s.selectedId === null ? undefined : s.usedPalettes[s.selectedId]))
  const params = block ? Object.entries(block.effect.params).filter(([, param]) => isShown(param, block.params)) : []

  return (
    <PanelSection title={block ? `${block.name ?? block.effect.name} settings` : 'Settings'} action={action}>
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
          {/* A palette setting already shows the same colors itself. */}
          {palette && !params.some(([, param]) => param.type === 'palette') && <PaletteRow palette={palette} />}
          {/* A first version; the final design is task 4.10. */}
          {isLimited && (
            <p className="text-sm text-red-400">Limited: the image can't get larger than 2048 px on a side.</p>
          )}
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
  )
}
