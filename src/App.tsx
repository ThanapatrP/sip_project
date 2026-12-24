import { PreviewArea } from './ui/PreviewArea'
import { PipelinePanel } from './ui/PipelinePanel'
import { ParamsPanel } from './ui/ParamsPanel'

// Preview on the left (70% of the width), side panel on the right (30%).
// The side panel stacks the pipeline (block list) above the params of the
// selected block, like Photoshop's Layers + Properties panels.
function App() {
  return (
    <div className="flex h-dvh bg-neutral-900 text-neutral-200">
      <main className="w-[70%] min-w-0">
        <PreviewArea />
      </main>
      <aside className="flex w-[30%] min-w-0 flex-col border-l border-neutral-800 bg-neutral-950">
        <PipelinePanel />
        <ParamsPanel />
      </aside>
    </div>
  )
}

export default App
