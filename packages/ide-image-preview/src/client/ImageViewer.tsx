import { useEffect, useState, type ReactElement } from 'react'
import cssText from './ImageViewer.css'
import type { ImageViewerLabels } from './locales.ts'

export interface ImageViewerProps {
  readonly name: string
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly mime: string
  readonly labels: ImageViewerLabels
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function ImageViewer({ name, bytes, mime, labels }: ImageViewerProps): ReactElement {
  const [source, setSource] = useState<string | null>(null)
  const [dimensions, setDimensions] = useState<{ readonly width: number; readonly height: number } | null>(null)
  const [actualSize, setActualSize] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setDimensions(null)
    setFailed(false)
    setActualSize(false)
    let next: string | null = null
    try {
      next = URL.createObjectURL(new Blob([bytes], { type: mime }))
      setSource(next)
    } catch {
      setSource(null)
      setFailed(true)
      return
    }
    return () => {
      if (next !== null) URL.revokeObjectURL(next)
    }
  }, [bytes, mime])

  return (
    <div className={`dsh-image-viewer${actualSize ? ' is-actual' : ''}`} data-dsh-image-viewer>
      <style>{cssText}</style>
      <div className="dsh-image-viewer-toolbar">
        <span className="dsh-image-viewer-name" title={name}>{name}</span>
        {dimensions !== null && (
          <span className="dsh-image-viewer-meta">{dimensions.width} × {dimensions.height}</span>
        )}
        <span className="dsh-image-viewer-meta">{formatBytes(bytes.byteLength)}</span>
        <div className="dsh-image-viewer-controls" role="group" aria-label={labels.controls}>
          <button
            type="button"
            className="dsh-image-viewer-button"
            aria-pressed={!actualSize}
            title={labels.fit}
            onClick={() => { setActualSize(false) }}
          >{labels.fit}</button>
          <button
            type="button"
            className="dsh-image-viewer-button"
            aria-pressed={actualSize}
            title={labels.actual}
            onClick={() => { setActualSize(true) }}
          >{labels.actual}</button>
        </div>
      </div>
      {failed || source === null ? (
        <div className="dsh-image-viewer-message is-error" role="alert">{labels.failed}</div>
      ) : (
        <div className="dsh-image-viewer-stage">
          <img
            className="dsh-image-viewer-image"
            src={source}
            alt={name}
            draggable={false}
            onLoad={event => {
              setFailed(false)
              setDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
            }}
            onError={() => { setFailed(true) }}
          />
        </div>
      )}
    </div>
  )
}
