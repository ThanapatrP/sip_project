import { Component, type ReactNode, useEffect, useState } from 'react'
import { onEdit, usePipeline } from '../pipeline/store'
import { Button } from './Button'
import { ErrorMessage } from './Message'
import { savePreset } from './usePresetFile'

interface State {
  error: unknown
  hasCrashed: boolean
}

// When a component throws while it is drawn, React removes the whole page. An
// "error boundary" catches that and shows something else instead. React only
// offers this for class components, so this is the one class in the app.
//
// The pipeline is in the store and the image in App, both outside of what
// crashed, so they are still there when the page is drawn again.
export class CrashGuard extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, hasCrashed: false }

  static getDerivedStateFromError(error: unknown): State {
    return { error, hasCrashed: true }
  }

  retry = () => this.setState({ error: null, hasCrashed: false })

  render() {
    return this.state.hasCrashed ? <CrashScreen error={this.state.error} onRetry={this.retry} /> : this.props.children
  }
}

function CrashScreen({ error, onRetry }: { error: unknown; onRetry(): void }) {
  const canUndo = usePipeline((s) => s.past.length > 0)
  const undo = usePipeline((s) => s.undo)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Also for an undo with the keyboard, or a preset dropped on the window.
  useEffect(() => onEdit(onRetry), [onRetry])

  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 overflow-y-auto bg-neutral-900 p-6 text-center text-neutral-200">
      <h1 className="text-lg font-medium">Something went wrong</h1>
      <p className="max-w-md text-sm text-neutral-400">
        {canUndo
          ? 'Undoing your last change may fix it. You can also save your effects as a preset, and open it again after reloading.'
          : 'You can save your effects as a preset, and open it again after reloading.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {canUndo && (
          <Button
            onClick={() => {
              undo()
              onRetry()
            }}
          >
            Undo last change
          </Button>
        )}
        <Button onClick={() => savePreset().then(setSaveError)}>Save preset</Button>
        <Button onClick={() => location.reload()} title="Starts again with the example image">
          Reload
        </Button>
      </div>
      {saveError && <ErrorMessage onClose={() => setSaveError(null)}>{saveError}</ErrorMessage>}
      <p className="max-w-md text-xs break-words text-neutral-500">{error instanceof Error ? error.message : String(error)}</p>
    </div>
  )
}
