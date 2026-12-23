declare module '*.css' {
  const text: string
  export default text
}

declare module '*.svg' {
  const text: string
  export default text
}

interface Window {
  readonly __gpsIdeDesktopDrag?: {
    getPathForFile(file: File): string
    startDrag(paths: readonly string[]): Promise<unknown>
  }
  readonly __gpsIdeDesktopWindow?: {
    isFullscreen(): Promise<boolean>
    onFullscreenChange(listener: (fullscreen: boolean) => void): () => void
  }
}
