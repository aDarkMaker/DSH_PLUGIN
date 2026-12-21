export type WorkspaceFileChange =
  | { readonly absolutePath: string; readonly version: string }
  | { readonly absolutePath: string; readonly absent: true }

export type WorkspaceFileWatchFrame =
  | { readonly kind: 'ready' }
  | { readonly kind: 'change'; readonly change: WorkspaceFileChange }

interface SupervisedStreamItem<T> {
  readonly value: T
  accept(): void
}

interface SupervisedStream<T> extends AsyncIterable<SupervisedStreamItem<T>> {
  dispose(): Promise<void>
}

interface StreamOptions<T> {
  readonly name: string
  readonly open: (signal: AbortSignal) => AsyncIterable<T>
  readonly ended: (accepted: boolean) => Error
}

export interface WorkspaceFilesRemoteService {
  $stream<T>(options: StreamOptions<T>): SupervisedStream<T>
  readonly workspaceFiles: {
    changes(sessionId: string, path: string, signal: AbortSignal): AsyncIterable<WorkspaceFileWatchFrame>
  }
}

export type WorkspaceWatchListener = (path: string, frame: WorkspaceFileWatchFrame) => void

interface ActiveWatch {
  readonly stream: SupervisedStream<WorkspaceFileWatchFrame>
  disposed: boolean
}

export class WorkspaceWatchSet {
  private readonly watches = new Map<string, ActiveWatch>()
  private disposed = false

  constructor(
    private readonly remote: WorkspaceFilesRemoteService,
    private readonly sessionId: string,
    private readonly onFrame: WorkspaceWatchListener,
  ) {}

  sync(paths: readonly string[]): void {
    if (this.disposed) return
    const wanted = new Set(paths)
    for (const [path, watch] of this.watches) {
      if (wanted.has(path)) continue
      this.watches.delete(path)
      watch.disposed = true
      void watch.stream.dispose()
    }
    for (const path of wanted) {
      if (this.watches.has(path)) continue
      this.watches.set(path, this.start(path))
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const watch of this.watches.values()) {
      watch.disposed = true
      void watch.stream.dispose()
    }
    this.watches.clear()
  }

  private start(path: string): ActiveWatch {
    const stream = this.remote.$stream<WorkspaceFileWatchFrame>({
      name: `ide watch ${this.sessionId} ${path}`,
      open: signal => this.remote.workspaceFiles.changes(this.sessionId, path, signal),
      ended: () => new Error(`IDE file watch ended: ${path}`),
    })
    const watch: ActiveWatch = { stream, disposed: false }
    void (async () => {
      try {
        for await (const item of stream) {
          if (watch.disposed) break
          if (item.value.kind === 'ready') item.accept()
          this.onFrame(path, item.value)
        }
      } catch {
        // Watch failures leave the current files on screen; a later subscription retries.
      }
    })()
    return watch
  }
}
