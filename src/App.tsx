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
  // Dither strength (task 1.8). It lives here because the settings panel
  // changes it and the preview draws with it. Task 2.9 moves it into a store.
  //
  // At 0.15 pure palette colors stay clean, except PICO-8's two lightest
  // (#FFF1E8 and #FFCCAA), which speck into each other a little. All 16 stay
  // clean up to about 0.127.
  const [strength, setStrength] = useState(0.15)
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
          strength={strength}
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
