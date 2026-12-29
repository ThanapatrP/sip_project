import { ShaderError } from '../gl'
import { ErrorMessage } from './Message'
import { ShaderErrorPanel } from './ShaderErrorPanel'

/** What the engine threw, for the user. */
export function RenderError({ error }: { error: unknown }) {
  if (error instanceof ShaderError) return <ShaderErrorPanel error={error} />
  return <ErrorMessage>{(error as Error).message}</ErrorMessage>
}
