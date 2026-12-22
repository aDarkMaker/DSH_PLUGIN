export const IMAGE_PREVIEW_ID = '@adarkmaker/dsh-plugin-ide-image-preview/image'

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif'] as const

export const IMAGE_BINARY_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif'] as const

const MIME_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  avif: 'image/avif',
}

export function imageExtensionOfName(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase()
}

export function imageNameOfPath(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name
}

export function imageNameOfAddress(address: string): string {
  try {
    const pathname = new URL(address).pathname
    return decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1))
  } catch {
    const name = address.split(/[?#]/u)[0]?.split('/').pop() ?? ''
    try {
      return decodeURIComponent(name)
    } catch {
      return name
    }
  }
}

export function imageMimeForName(name: string): string {
  return MIME_TYPES[imageExtensionOfName(name)] ?? 'application/octet-stream'
}
