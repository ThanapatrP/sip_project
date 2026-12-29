// Preset files: text on disk ↔ a preset. preset.ts checks what is inside.
//
// Files are JSONC, JSON that allows comments and trailing commas, and plain
// JSON is valid JSONC, so both can be opened. The app doesn't write comments
// itself yet (tasks.md → Not scheduled yet).

import { type ParseError, parse, printParseErrorCode } from 'jsonc-parser'
import { type Preset, PresetError, presetFromJson, presetToJson } from './preset'

/** For the file picker. ".sip.jsonc" files count as ".jsonc". */
export const PRESET_FILE_TYPES = ['.jsonc', '.json'] as const

/** By the name: browsers don't know the type of a .jsonc file. */
export function firstPresetFile(files: readonly File[]): File | undefined {
  return files.find((f) => PRESET_FILE_TYPES.some((type) => f.name.toLowerCase().endsWith(type)))
}

export function presetToText(preset: Preset): string {
  return JSON.stringify(presetToJson(preset), null, 2) + '\n'
}

/** Throws a PresetError with a message for the user. */
export function presetFromText(text: string): Preset {
  const errors: ParseError[] = []
  // A real parser, not "strip the comments, then JSON.parse": shader code in a
  // preset can contain // inside a string.
  const data: unknown = parse(text, errors, { allowTrailingComma: true })
  if (errors.length > 0) {
    // One mistake often causes more errors further on, so only the first is useful.
    const [{ error, offset }] = errors
    const line = text.slice(0, offset).split('\n').length
    // 'CommaExpected' → 'comma expected'
    const problem = printParseErrorCode(error).replace(/\B[A-Z]/g, ' $&').toLowerCase()
    throw new PresetError(`This file isn't valid JSON. Line ${line}: ${problem}.`)
  }
  return presetFromJson(data)
}

/** "Tinted halftone" → "Tinted halftone.sip.jsonc". Characters that Windows doesn't allow in file names become "-". */
export function presetFileName(name: string | undefined): string {
  const safe = (name ?? '').replace(/[\\/:*?"<>|]/g, '-').trim()
  return `${safe || 'preset'}.sip.jsonc`
}
