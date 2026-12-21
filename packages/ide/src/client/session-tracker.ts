export interface WorkspaceItem {
  readonly workspaceId: string
  readonly title: string
  readonly path: string
  readonly sessionIds: readonly string[]
  readonly createdAt: string
}

export interface WorkspaceListObserver {
  getSnapshot(): { readonly items: readonly WorkspaceItem[] }
  subscribe(listener: () => void): () => void
}

export interface SessionSummaryLike {
  readonly id: string
  readonly updatedAt: number
}

export interface SessionListObserver {
  getSnapshot(): { readonly byId: Readonly<Record<string, SessionSummaryLike | undefined>> }
  subscribe(listener: () => void): () => void
}

export interface RetainObserver {
  getSnapshot(): { readonly retainedBy?: Readonly<Record<string, number>> }
  subscribe(listener: () => void): () => void
}

export interface SessionsService {
  readonly list: SessionListObserver
  retainInfo(sessionId: string): RetainObserver
}

export interface PanelInfoObserver {
  getSnapshot(): { readonly activePanelId: string | null }
  subscribe(listener: () => void): () => void
}

export interface IdeSessionTarget {
  readonly sessionId: string
  readonly workspaceId: string
  readonly workspaceTitle: string
}

export class ActiveIdeSessionTracker {
  private current: IdeSessionTarget | null = null
  private lastStable: IdeSessionTarget | null = null
  private readonly listeners = new Set<() => void>()
  private readonly retainSubscriptions = new Map<string, () => void>()
  private readonly sourceSubscriptions: (() => void)[] = []
  private started = false
  private disposed = false

  constructor(
    private readonly workspaces: WorkspaceListObserver,
    private readonly sessions: SessionsService,
    private readonly panelInfo: PanelInfoObserver,
  ) {}

  getSnapshot = (): IdeSessionTarget | null => this.current

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.started || this.disposed) return
    this.started = true
    this.sourceSubscriptions.push(
      this.workspaces.subscribe(() => {
        this.syncRetains()
        this.recompute()
      }),
      this.sessions.list.subscribe(() => {
        this.syncRetains()
        this.recompute()
      }),
      this.panelInfo.subscribe(() => this.recompute()),
    )
    this.syncRetains()
    this.recompute()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const unsubscribe of this.sourceSubscriptions.splice(0)) unsubscribe()
    for (const unsubscribe of this.retainSubscriptions.values()) unsubscribe()
    this.retainSubscriptions.clear()
    this.listeners.clear()
  }

  private syncRetains(): void {
    const wanted = new Set<string>()
    for (const workspace of this.workspaces.getSnapshot().items) {
      for (const sessionId of workspace.sessionIds) wanted.add(sessionId)
    }
    for (const [sessionId, unsubscribe] of this.retainSubscriptions) {
      if (!wanted.has(sessionId)) {
        unsubscribe()
        this.retainSubscriptions.delete(sessionId)
      }
    }
    for (const sessionId of wanted) {
      if (this.retainSubscriptions.has(sessionId)) continue
      this.retainSubscriptions.set(sessionId, this.sessions.retainInfo(sessionId).subscribe(() => this.recompute()))
    }
  }

  private isMainView(sessionId: string): boolean {
    return (this.sessions.retainInfo(sessionId).getSnapshot().retainedBy?.mainView ?? 0) > 0
  }

  private recompute(): void {
    if (this.disposed) return
    const items = this.workspaces.getSnapshot().items
    const byId = this.sessions.list.getSnapshot().byId
    let main: IdeSessionTarget | undefined
    let mainUpdatedAt = Number.NEGATIVE_INFINITY
    let latest: IdeSessionTarget | undefined
    let latestUpdatedAt = Number.NEGATIVE_INFINITY
    for (const workspace of items) {
      for (const sessionId of workspace.sessionIds) {
        const updatedAt = byId[sessionId]?.updatedAt ?? Number.NEGATIVE_INFINITY
        const candidate = { sessionId, workspaceId: workspace.workspaceId, workspaceTitle: workspace.title }
        if (updatedAt > latestUpdatedAt) {
          latest = candidate
          latestUpdatedAt = updatedAt
        }
        if (this.isMainView(sessionId) && updatedAt > mainUpdatedAt) {
          main = candidate
          mainUpdatedAt = updatedAt
        }
      }
    }
    if (main !== undefined) this.lastStable = main
    let next: IdeSessionTarget | null | undefined = main
    if (next === undefined && this.lastStable !== null && this.panelInfo.getSnapshot().activePanelId !== null) {
      next = this.lastStable
    }
    next ??= latest
    if (next === undefined) next = null
    const previous = this.current
    if (previous === next
      || (previous !== null && next !== null
        && previous.sessionId === next.sessionId
        && previous.workspaceId === next.workspaceId
        && previous.workspaceTitle === next.workspaceTitle)) return
    this.current = next
    for (const listener of this.listeners) listener()
  }
}
