import { useEffect, useState } from 'react'
import { ACCEPTED_IMAGE_TYPES } from './image/sourceImage'
import { useSourceImage } from './image/useSourceImage'
import { platform } from './platform'
import { PreviewArea } from './ui/PreviewArea'
import { PipelinePanel } from './ui/PipelinePanel'
import { ParamsPanel } from './ui/ParamsPanel'
import { AddEffectList } from './ui/AddEffectList'
import { PanelSection } from './ui/PanelSection'
import { CloseButton, Popup } from './ui/Popup'
import { useIsSmallScreen } from './ui/useIsSmallScreen'
import { usePipeline } from './pipeline/store'

// Preview on the left (70% of the width), side panel on the right (30%).
// The side panel stacks the pipeline (block list) above the params of the
// selected block, like Photoshop's Layers + Properties panels.
//
// On a phone that is too narrow, so there the preview is the top half and the
// block list the bottom half, or left and right when the phone is on its side.
// Tapping a block opens its settings in a window over the block list's half
// only, so the preview is never covered.
function App() {
  const { image, error, openFiles } = useSourceImage()
  const [isDragging, setIsDragging] = useState(false)
  const isSmall = useIsSmallScreen()
  const [popup, setPopup] = useState<'settings' | 'add' | null>(null)
  const addBlock = usePipeline((s) => s.addBlock)
  const closePopup = () => setPopup(null)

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
    <div className="flex h-dvh flex-col bg-neutral-900 text-neutral-200 landscape:flex-row desktop:flex-row">
      <main className="h-1/2 min-w-0 landscape:h-full landscape:w-1/2 desktop:h-full desktop:w-[70%]">
        <PreviewArea
          image={image}
          error={error}
          isDragging={isDragging}
          onOpenClick={pickImage}
        />
      </main>
      <aside className="relative flex h-1/2 min-w-0 flex-col border-t border-neutral-800 bg-neutral-950 landscape:h-full landscape:w-1/2 landscape:border-t-0 landscape:border-l desktop:h-full desktop:w-[30%] desktop:border-t-0 desktop:border-l">
        <div className="flex min-h-0 flex-1 flex-col" inert={isSmall && popup !== null}>
          <PipelinePanel
            onOpenBlock={() => isSmall && setPopup('settings')}
            onAddEffect={isSmall ? () => setPopup('add') : undefined}
          />
        </div>
        {!isSmall && (
          <div className="flex min-h-0 flex-1 flex-col border-t border-neutral-800">
            <ParamsPanel />
          </div>
        )}
        {isSmall && popup === 'settings' && (
          <Popup label="Settings" onClose={closePopup}>
            <ParamsPanel action={<CloseButton onClick={closePopup} />} />
          </Popup>
        )}
        {isSmall && popup === 'add' && (
          <Popup label="Add effect" onClose={closePopup}>
            <PanelSection title="Add effect" action={<CloseButton onClick={closePopup} />}>
              <AddEffectList
                onPick={(effect) => {
                  addBlock(effect)
                  closePopup()
                }}
              />
            </PanelSection>
          </Popup>
        )}
      </aside>
    </div>
  )
}

export default App
