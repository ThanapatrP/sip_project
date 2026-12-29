import { useEffect, useState } from 'react'
import { ACCEPTED_IMAGE_TYPES, firstImageFile } from './image/sourceImage'
import { useSourceImage } from './image/useSourceImage'
import { firstPresetFile } from './pipeline/presetFile'
import { platform } from './platform'
import { Divider } from './ui/Divider'
import { PreviewArea } from './ui/PreviewArea'
import { PipelinePanel } from './ui/PipelinePanel'
import { ParamsPanel } from './ui/ParamsPanel'
import { AddEffectList } from './ui/AddEffectList'
import { CrashGuard } from './ui/CrashScreen'
import { PanelSection } from './ui/PanelSection'
import { CloseButton, Popup } from './ui/Popup'
import { UndoButtons } from './ui/UndoButtons'
import { useIsSmallScreen } from './ui/useIsSmallScreen'
import { usePresetFile } from './ui/usePresetFile'
import { useUndoKeys } from './ui/useUndoKeys'
import { usePipeline } from './pipeline/store'

// Preview on the left (70% of the width), side panel on the right (30%).
// The side panel stacks the pipeline (block list) above the params of the
// selected block, like Photoshop's Layers + Properties panels.
//
// On a phone that is too narrow, so there the preview is the top half and the
// block list the bottom half, or left and right when the phone is on its side.
// Tapping a block opens its settings in a window over the block list's half
// only, so the preview is never covered.
//
// These are the starting sizes: dragging the handle between the two changes them.

/** The panel's part of the window: at first, and how far it can be dragged. */
const PANEL = {
  phone: { start: 0.5, min: 0.25, max: 0.75 },
  desktop: { start: 0.3, min: 0.2, max: 0.6 },
}

function App() {
  const { image, error, clearError, opening, openFiles } = useSourceImage()
  const presetFile = usePresetFile()
  const openPreset = presetFile.open
  const [isDragging, setIsDragging] = useState(false)
  const isSmall = useIsSmallScreen()
  useUndoKeys()
  const [popup, setPopup] = useState<'settings' | 'add' | null>(null)
  const addBlock = usePipeline((s) => s.addBlock)
  // Each layout keeps its own size, so turning a tablet or resizing the window doesn't mix them up.
  const [shares, setShares] = useState({ phone: PANEL.phone.start, desktop: PANEL.desktop.start })
  const layout = isSmall ? 'phone' : 'desktop'
  const setShare = (share: number) => setShares((s) => ({ ...s, [layout]: share }))
  const closePopup = () => setPopup(null)

  // Files can be dropped anywhere on the window. The returned cleanup removes
  // the listeners, which also keeps StrictMode's double mount from adding them twice.
  useEffect(() => {
    const onDrop = (files: File[]) => {
      const preset = firstPresetFile(files)
      if (preset) {
        // On a small screen, the settings window would cover the block list and any error about the file.
        setPopup(null)
        openPreset(preset)
      }
      if (!preset || firstImageFile(files)) openFiles(files)
    }
    return platform.onFileDrop({ onDrop, onDragChange: setIsDragging })
  }, [openFiles, openPreset])

  const pickImage = async () => {
    const file = await platform.pickFile(ACCEPTED_IMAGE_TYPES)
    if (file) openFiles([file])
  }

  return (
    <CrashGuard>
      <div className="flex h-dvh flex-col bg-neutral-900 text-neutral-200 landscape:flex-row desktop:flex-row">
        {/* Takes what the panel leaves. On desktop never less than its row of buttons needs. */}
        <main className="min-h-0 min-w-0 flex-1 desktop:min-w-[32rem]">
          <PreviewArea
            image={image}
            error={error}
            onClearError={clearError}
            opening={opening}
            isDragging={isDragging}
            onOpenClick={pickImage}
          />
        </main>
        <aside
          style={{ flexBasis: `${shares[layout] * 100}%` }}
          className="flex min-h-0 min-w-0 flex-col border-t border-neutral-800 bg-neutral-950 landscape:flex-row landscape:border-t-0 landscape:border-l desktop:flex-row desktop:border-t-0 desktop:border-l"
        >
          <Divider
            share={shares[layout]}
            min={PANEL[layout].min}
            max={PANEL[layout].max}
            onChange={setShare}
            onReset={() => setShare(PANEL[layout].start)}
          />
          {/* The settings window covers this, and not the handle. */}
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col" inert={isSmall && popup !== null}>
              <PipelinePanel
                presetFile={presetFile}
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
                <ParamsPanel
                  action={
                    // The window covers the undo buttons of the block list.
                    <div className="flex shrink-0 items-center">
                      <UndoButtons />
                      <CloseButton onClick={closePopup} />
                    </div>
                  }
                />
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
          </div>
        </aside>
      </div>
    </CrashGuard>
  )
}

export default App
