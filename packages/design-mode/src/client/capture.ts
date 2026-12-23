export interface CaptureViewport {
  readonly width: number
  readonly height: number
  readonly dpr: number
}

export interface NativeCaptureImage {
  readonly getSize: () => { readonly width: number; readonly height: number }
  readonly toDataURL: () => string
}

export interface CapturedViewportImage {
  readonly dataUrl: string
  readonly source: 'native' | 'dom'
}

export interface CaptureViewportOptions {
  readonly viewport: CaptureViewport
  readonly captureNative: (rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }) => Promise<NativeCaptureImage>
  readonly captureDom: () => Promise<string>
  readonly timeoutMs?: number
}

export function withTimeout<T>(promise: Promise<T>, milliseconds: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { reject(new Error(label + ' timed out')) }, milliseconds)
    promise.then(
      value => { clearTimeout(timer); resolve(value) },
      error => { clearTimeout(timer); reject(error) },
    )
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function nativeCaptureRect(viewport: { readonly width: number; readonly height: number }): {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
} {
  return {
    x: 0,
    y: 0,
    width: Math.max(1, Math.round(viewport.width)),
    height: Math.max(1, Math.round(viewport.height)),
  }
}

export function nativeCaptureMatchesViewport(image: NativeCaptureImage, viewport: CaptureViewport): boolean {
  const size = image.getSize()
  if (size.width <= 0 || size.height <= 0 || viewport.width <= 0 || viewport.height <= 0) return false
  const capturedAspect = size.width / size.height
  const viewportAspect = viewport.width / viewport.height
  if (Math.abs(capturedAspect / viewportAspect - 1) > 0.02) return false
  const dataUrl = image.toDataURL()
  return dataUrl.startsWith('data:image/') && dataUrl.length > 64
}

export async function captureViewportImage(options: CaptureViewportOptions): Promise<CapturedViewportImage> {
  const { viewport, captureNative, captureDom, timeoutMs = 2500 } = options
  let nativeError = ''
  try {
    const image = await withTimeout(
      captureNative(nativeCaptureRect(viewport)),
      timeoutMs,
      'webview screenshot',
    )
    if (nativeCaptureMatchesViewport(image, viewport)) {
      return { dataUrl: image.toDataURL(), source: 'native' }
    }
    nativeError = 'webview screenshot did not cover the visible viewport'
  } catch (error) {
    nativeError = errorMessage(error)
  }
  try {
    const dataUrl = await captureDom()
    if (dataUrl !== '') return { dataUrl, source: 'dom' }
    throw new Error('page screenshot failed')
  } catch (error) {
    throw new Error(nativeError === '' ? errorMessage(error) : `${errorMessage(error)} (${nativeError})`)
  }
}
