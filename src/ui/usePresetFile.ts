import { useCallback, useEffect, useState } from 'react'
import { PRESET_FILE_TYPES, presetFileName, presetFromText, presetToText } from '../pipeline/presetFile'
import { onEdit, usePipeline } from '../pipeline/store'
import { platform } from '../platform'

/** Saves the pipeline as a preset file. Resolves to what went wrong, or null. */
export async function savePreset(): Promise<string | null> {
  try {
    const { presetInfo, blocks } = usePipeline.getState()
    const text = presetToText({ info: presetInfo, blocks })
    await platform.saveFile(new Blob([text], { type: 'application/json' }), presetFileName(presetInfo.name))
    return null
  } catch (e) {
    return `Couldn't save the preset. ${(e as Error).message}`
  }
}

/** Opening and saving the pipeline as a file, and what went wrong with that. */
export function usePresetFile() {
  const [error, setError] = useState<string | null>(null)
  const clearError = useCallback(() => setError(null), [])
  useEffect(() => onEdit(clearError), [clearError])

  const open = useCallback(async (file: File) => {
    try {
      // If anything is wrong with the file this throws first, so the current pipeline stays as it is.
      const preset = presetFromText(await file.text())
      setError(null)
      usePipeline.getState().openPreset(preset)
    } catch (e) {
      setError(`Couldn't open "${file.name}". ${(e as Error).message}`)
    }
  }, [])

  const pick = async () => {
    const file = await platform.pickFile(PRESET_FILE_TYPES)
    if (file) open(file)
  }

  const save = async () => setError(await savePreset())

  return { error, clearError, open, pick, save }
}

export type PresetFile = ReturnType<typeof usePresetFile>
