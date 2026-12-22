import { useEffect, useState, type ReactElement } from 'react'
import type { IdeImagePreviewContext } from '../../../ide/src/client/preview-extension-api.ts'
import cssText from './ImageViewer.css'
import { ImageViewer } from './ImageViewer.tsx'
import { imageMimeForName, imageNameOfPath } from './image-formats.ts'
import { imageViewerLabels, type Translate } from './locales.ts'

interface ImageIdePreviewProps {
  readonly context: IdeImagePreviewContext
  readonly t: Translate
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly bytes: Uint8Array<ArrayBuffer>; readonly mime: string }

function bytesFromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function ImageIdePreview({ context, t }: ImageIdePreviewProps): ReactElement {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const labels = imageViewerLabels(t)
  const name = imageNameOfPath(context.path)

  useEffect(() => {
    const controller = new AbortController()
    setState({ kind: 'loading' })
    void context.loadAsset(controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (!result.ok) {
        setState({ kind: 'error', message: result.error.message })
        return
      }
      try {
        setState({ kind: 'ready', bytes: bytesFromBase64(result.value.base64), mime: result.value.mime })
      } catch (error) {
        setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    })
    return () => controller.abort()
  }, [attempt, context.path, context.sessionId])

  if (state.kind === 'ready') {
    return (
      <ImageViewer
        name={name}
        bytes={state.bytes}
        mime={state.mime === '' ? imageMimeForName(name) : state.mime}
        labels={labels}
      />
    )
  }

  return (
    <div className="dsh-image-viewer">
      <style>{cssText}</style>
      <div
        className={`dsh-image-viewer-message${state.kind === 'error' ? ' is-error' : ''}`}
        role={state.kind === 'error' ? 'alert' : 'status'}
      >
        {state.kind === 'loading'
          ? labels.loading
          : (
            <>
              <span>{labels.failed}{state.message === '' ? '' : `: ${state.message}`}</span>
              <button type="button" className="dsh-image-viewer-retry" onClick={() => { setAttempt(value => value + 1) }}>
                {labels.retry}
              </button>
            </>
          )}
      </div>
    </div>
  )
}
