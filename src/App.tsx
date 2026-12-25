import { useEffect, useMemo, useState } from 'react'
import { bayerDither } from './effects/bayerDither'
import { ACCEPTED_IMAGE_TYPES } from './image/sourceImage'
import { useSourceImage } from './image/useSourceImage'
import { createBlock } from './pipeline/block'
import { platform } from './platform'
import { PreviewArea } from './ui/PreviewArea'
import { PipelinePanel } from './ui/PipelinePanel'
import { ParamsPanel } from './ui/ParamsPanel'

const DITHER_BLOCK = createBlock(bayerDither)

// Preview on the left (70% of the width), side panel on the right (30%).
// The side panel stacks the pipeline (block list) above the params of the
// selected block, like Photoshop's Layers + Properties panels.
function App() {
  // Dither strength (task 1.8). It lives here because the settings panel
  // changes it and the preview draws with it. Task 2.9 moves it into a store.
  const [strength, setStrength] = useState<number>(bayerDither.params.strength.default)
  // useMemo keeps this the same array until the strength changes, because a
  // new array means the pipeline has to run again.
  const blocks = useMemo(
    () => [{ ...DITHER_BLOCK, params: { ...DITHER_BLOCK.params, strength } }],
    [strength],
  )
  const { image, error, openFiles } = useSourceImage()
  const [isDragging, setIsDragging] = useState(false)

  // Files can be dropped anywhere on the window. The returned cleanup removes
  // the listeners, which also keeps StrictMode's double mount from adding them twice.
  useEffect(
    () => platform.onFileDrop({ onDrop: openFiles, onDragChange: setIsDragging }),
    [openFiles],
  )

  const pickImage = async () => {
    const file = await platform.pickFile(ACCEPTED_IMAGE_TYPES)
    if (file) openFiles([file])
  }

  return (
    <div className="flex h-dvh bg-neutral-900 text-neutral-200">
      <main className="w-[70%] min-w-0">
        <PreviewArea
          image={image}
          error={error}
          isDragging={isDragging}
          blocks={blocks}
          onOpenClick={pickImage}
        />
      </main>
      <aside className="flex w-[30%] min-w-0 flex-col border-l border-neutral-800 bg-neutral-950">
        <PipelinePanel />
        <ParamsPanel strength={strength} onStrengthChange={setStrength} />
      </aside>
    </div>
  )
}

export default App
