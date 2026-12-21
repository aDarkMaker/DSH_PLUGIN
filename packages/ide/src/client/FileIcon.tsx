import type { ReactElement } from 'react'
import { fileIconFor } from './file-icons.ts'

export function FileIcon({ name, kind = 'file', size = 14 }: {
  readonly name: string
  readonly kind?: 'file' | 'directory' | 'other'
  readonly size?: number
}): ReactElement {
  return (
    <img
      className="gps-ide-fileIcon"
      src={fileIconFor(name, kind)}
      width={size}
      height={size}
      alt=""
      draggable={false}
    />
  )
}
