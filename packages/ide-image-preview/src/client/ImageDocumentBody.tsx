import type { ReactElement } from 'react'
import { ImageViewer } from './ImageViewer.tsx'
import { imageMimeForName, imageNameOfAddress } from './image-formats.ts'
import { imageViewerLabels, type Translate } from './locales.ts'

export interface ImageDocumentBodyProps {
  readonly resourceAddress: string
  readonly content: {
    readonly kind: string
    readonly data?: Uint8Array<ArrayBuffer>
  }
  readonly t: Translate
}

export function ImageDocumentBody({ resourceAddress, content, t }: ImageDocumentBodyProps): ReactElement | null {
  if (content.kind !== 'bytes' || content.data === undefined) return null
  const name = imageNameOfAddress(resourceAddress)
  return (
    <ImageViewer
      name={name}
      bytes={content.data}
      mime={imageMimeForName(name)}
      labels={imageViewerLabels(t)}
    />
  )
}
