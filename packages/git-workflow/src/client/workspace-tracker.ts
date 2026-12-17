export interface GitWorkspace {
  readonly workspaceId: string
  readonly title: string
  readonly path: string
}

export interface WorkspaceItem extends GitWorkspace {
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

export interface RetainInfoLike {
  readonly retainedBy?: Readonly<Record<string, number>>
}

export interface RetainObserver {
  getSnapshot(): RetainInfoLike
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

function workspaceOf(item: WorkspaceItem): GitWorkspace {
  return { workspaceId: item.workspaceId, title: item.title, path: item.path }
}

export class ActiveWorkspaceTracker {
  private current: GitWorkspace | null = null
  private lastStableId: string | undefined
  private readonly listeners = new Set<() => void>()
  private readonly retainSubscriptions = new Map<string, () => void>()
  private readonly sourceSubscriptions: (() => void)[] = []
  private started = false
  private disposed = false

  constructor(
    private readonly workspaces: WorkspaceListObserver,
    private readonly sessions: SessionsService,
    private readonly panelInfo?: PanelInfoObserver,
  ) {}

  getSnapshot = (): GitWorkspace | null => this.current

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.started || this.disposed) return
    this.started = true
    this.sourceSubscriptions.push(
      this.workspaces.subscribe(() => {
        this.syncRetainSubscriptions()
        this.recompute()
      }),
      this.sessions.list.subscribe(() => {
        this.syncRetainSubscriptions()
        this.recompute()
      }),
    )
    if (this.panelInfo !== undefined) this.sourceSubscriptions.push(this.panelInfo.subscribe(() => this.recompute()))
    this.syncRetainSubscriptions()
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

  private syncRetainSubscriptions(): void {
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
      const unsubscribe = this.sessions.retainInfo(sessionId).subscribe(() => this.recompute())
      this.retainSubscriptions.set(sessionId, unsubscribe)
    }
  }

  private isMainView(sessionId: string): boolean {
    return (this.sessions.retainInfo(sessionId).getSnapshot().retainedBy?.mainView ?? 0) > 0
  }

  private recompute(): void {
    if (this.disposed) return
    const items = this.workspaces.getSnapshot().items
    const byId = this.sessions.list.getSnapshot().byId
    let main: WorkspaceItem | undefined
    let mainUpdatedAt = Number.NEGATIVE_INFINITY
    for (const workspace of items) {
      for (const sessionId of workspace.sessionIds) {
        if (!this.isMainView(sessionId)) continue
        const updatedAt = byId[sessionId]?.updatedAt ?? Number.NEGATIVE_INFINITY
        if (main === undefined || updatedAt > mainUpdatedAt) {
          main = workspace
          mainUpdatedAt = updatedAt
        }
      }
    }

    let next: WorkspaceItem | undefined = main
    if (next === undefined && this.lastStableId !== undefined && this.panelInfo !== undefined
      && this.panelInfo.getSnapshot().activePanelId !== null) {
      next = items.find(item => item.workspaceId === this.lastStableId)
    }
    if (next === undefined) {
      let latest = Number.NEGATIVE_INFINITY
      for (const workspace of items) {
        let workspaceLatest = Number.NEGATIVE_INFINITY
        for (const sessionId of workspace.sessionIds) {
          const session = byId[sessionId]
          if (session !== undefined) workspaceLatest = Math.max(workspaceLatest, session.updatedAt)
        }
        if (workspaceLatest === Number.NEGATIVE_INFINITY) workspaceLatest = Date.parse(workspace.createdAt)
        if (!Number.isFinite(workspaceLatest)) workspaceLatest = 0
        if (next === undefined || workspaceLatest > latest) {
          next = workspace
          latest = workspaceLatest
        }
      }
    }

    if (next === undefined) this.lastStableId = undefined
    else this.lastStableId = next.workspaceId
    const snapshot = next === undefined ? null : workspaceOf(next)
    if (this.same(snapshot, this.current)) return
    this.current = snapshot
    for (const listener of this.listeners) listener()
  }

  private same(left: GitWorkspace | null, right: GitWorkspace | null): boolean {
    if (left === right) return true
    if (left === null || right === null) return false
    return left.workspaceId === right.workspaceId && left.title === right.title && left.path === right.path
  }
}
