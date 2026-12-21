import { format } from 'prettier'
import type { IdePrettierFormatRequest, IdePrettierFormatResult } from './types.ts'

export async function formatWithPrettier(request: IdePrettierFormatRequest, signal: AbortSignal): Promise<IdePrettierFormatResult> {
  try {
    if (signal.aborted) return { ok: false, error: 'Formatting was cancelled.' }
    const content = await format(request.content, { filepath: request.filepath })
    if (signal.aborted) return { ok: false, error: 'Formatting was cancelled.' }
    return { ok: true, value: { content, changed: content !== request.content } }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
