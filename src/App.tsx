import { useEffect, useState } from 'react'
import { ACCEPTED_IMAGE_TYPES } from './image/sourceImage'
import { useSourceImage } from './image/useSourceImage'
import { platform } from './platform'
import { PreviewArea } from './ui/PreviewArea'
import { PipelinePanel } from './ui/PipelinePanel'
import { ParamsPanel } from './ui/ParamsPanel'

// Preview on the left (70% of the width), side panel on the right (30%).
// The side panel stacks the pipeline (block list) above the params of the
// selected block, like Photoshop's Layers + Properties panels.
function App() {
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
          onOpenClick={pickImage}
        />
      </main>
      <aside className="flex w-[30%] min-w-0 flex-col border-l border-neutral-800 bg-neutral-950">
        <PipelinePanel />
        <ParamsPanel />
      </aside>
    </div>
  )
}

export default App
