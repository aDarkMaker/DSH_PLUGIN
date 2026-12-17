import type {
  GitActionResult, GitDiff, GitDiffRequest, GitGraphPage, GitSnapshot,
} from '../types.ts'
import { errorMessage, type GitWorkflowApi } from './api.ts'
import {
  browserStorage, clampDockHeight, readPreferences, writePreferences, type GitDockPreferences, type GitTab,
} from './preferences.ts'
import type { ActiveWorkspaceTracker, GitWorkspace } from './workspace-tracker.ts'

export interface GitDiffView {
  readonly request: GitDiffRequest
  readonly loading: boolean
  readonly value: GitDiff | null
  readonly error: string | null
}

export interface GitWorkflowState {
  readonly workspace: GitWorkspace | null
  readonly preferences: GitDockPreferences
  readonly snapshot: GitSnapshot | null
  readonly snapshotLoading: boolean
  readonly snapshotError: string | null
  readonly graph: GitGraphPage | null
  readonly graphLoading: boolean
  readonly graphError: string | null
  readonly busy: string | null
  readonly actionError: string | null
  readonly diff: GitDiffView | null
}

const GRAPH_PAGE_SIZE = 80

function actionFailure(message: string): GitActionResult {
  return { ok: false, error: { code: 'client', message } }
}

export class GitWorkflowController {
  private state: GitWorkflowState
  private readonly listeners = new Set<() => void>()
  private readonly snapshotAbort = { current: undefined as AbortController | undefined }
  private readonly graphAbort = { current: undefined as AbortController | undefined }
  private readonly diffAbort = { current: undefined as AbortController | undefined }
  private snapshotGeneration = 0
  private graphGeneration = 0
  private diffGeneration = 0
  private actionGeneration = 0
  private started = false
  private disposed = false
  private readonly stopTracker: () => void

  constructor(
    private readonly api: GitWorkflowApi,
    private readonly tracker: ActiveWorkspaceTracker,
    private readonly storage = browserStorage(),
  ) {
    this.state = {
      workspace: tracker.getSnapshot(),
      preferences: readPreferences(storage),
      snapshot: null,
      snapshotLoading: false,
      snapshotError: null,
      graph: null,
      graphLoading: false,
      graphError: null,
      busy: null,
      actionError: null,
      diff: null,
    }
    this.stopTracker = tracker.subscribe(() => this.setWorkspace(this.tracker.getSnapshot()))
  }

  getSnapshot = (): GitWorkflowState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.started || this.disposed) return
    this.started = true
    this.tracker.start()
    this.setWorkspace(this.tracker.getSnapshot())
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stopTracker()
    this.tracker.dispose()
    this.snapshotGeneration += 1
    this.graphGeneration += 1
    this.diffGeneration += 1
    this.actionGeneration += 1
    this.snapshotAbort.current?.abort()
    this.graphAbort.current?.abort()
    this.diffAbort.current?.abort()
    this.listeners.clear()
  }

  setCollapsed(collapsed: boolean): void {
    this.updatePreferences({ ...this.state.preferences, collapsed })
  }

  setHeight(height: number): void {
    this.updatePreferences({ ...this.state.preferences, height: clampDockHeight(height) })
  }

  setTab(tab: GitTab): void {
    if (this.state.preferences.tab === tab) return
    this.updatePreferences({ ...this.state.preferences, tab })
    if (tab === 'graph' && this.state.graph === null && !this.state.graphLoading) void this.loadGraph(true)
  }

  dismissActionError(): void {
    if (this.state.actionError !== null) this.setState({ actionError: null })
  }

  closeDiff(): void {
    this.diffGeneration += 1
    this.diffAbort.current?.abort()
    this.setState({ diff: null })
  }

  async refreshSnapshot(): Promise<void> {
    const workspace = this.state.workspace
    const generation = ++this.snapshotGeneration
    this.snapshotAbort.current?.abort()
    if (workspace === null) {
      this.setState({ snapshot: null, snapshotLoading: false, snapshotError: null })
      return
    }
    const abort = new AbortController()
    this.snapshotAbort.current = abort
    this.setState({ snapshotLoading: true, snapshotError: null })
    try {
      const snapshot = await this.api.snapshot(workspace.workspaceId, abort.signal)
      if (this.disposed || generation !== this.snapshotGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      this.setState({ snapshot, snapshotLoading: false, snapshotError: null })
    } catch (error: unknown) {
      if (this.disposed || generation !== this.snapshotGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      this.setState({ snapshotLoading: false, snapshotError: errorMessage(error) })
    }
  }

  async refresh(): Promise<void> {
    await this.refreshSnapshot()
    if (this.state.preferences.tab === 'graph' && this.state.workspace !== null) await this.loadGraph(true)
  }

  async loadGraph(reset: boolean): Promise<void> {
    const workspace = this.state.workspace
    if (workspace === null) return
    if (this.state.graphLoading) return
    const previous = this.state.graph
    if (!reset && (previous === null || previous.hasMore === false)) return
    const skip = reset ? 0 : previous?.commits.length ?? 0
    const generation = ++this.graphGeneration
    this.graphAbort.current?.abort()
    const abort = new AbortController()
    this.graphAbort.current = abort
    this.setState({ graphLoading: true, graphError: null, ...(reset ? { graph: null } : {}) })
    try {
      const page = await this.api.graph(workspace.workspaceId, { skip, limit: GRAPH_PAGE_SIZE }, abort.signal)
      if (this.disposed || generation !== this.graphGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      const merged: GitGraphPage = reset || previous === null
        ? page
        : { ...page, commits: [...previous.commits, ...page.commits] }
      this.setState({ graph: merged, graphLoading: false, graphError: null })
    } catch (error: unknown) {
      if (this.disposed || generation !== this.graphGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      this.setState({ graphLoading: false, graphError: errorMessage(error) })
    }
  }

  async loadMoreGraph(): Promise<void> {
    await this.loadGraph(false)
  }

  async loadDiff(request: GitDiffRequest): Promise<void> {
    const workspace = this.state.workspace
    if (workspace === null) return
    const generation = ++this.diffGeneration
    this.diffAbort.current?.abort()
    const abort = new AbortController()
    this.diffAbort.current = abort
    this.setState({ diff: { request, loading: true, value: null, error: null } })
    try {
      const value = await this.api.diff(workspace.workspaceId, request, abort.signal)
      if (this.disposed || generation !== this.diffGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      this.setState({ diff: { request, loading: false, value, error: null } })
    } catch (error: unknown) {
      if (this.disposed || generation !== this.diffGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) return
      this.setState({ diff: { request, loading: false, value: null, error: errorMessage(error) } })
    }
  }

  async stageAll(): Promise<GitActionResult> {
    return this.perform('stage-all', id => this.api.stage(id, { all: true }))
  }

  async stage(paths: readonly string[]): Promise<GitActionResult> {
    return this.perform('stage', id => this.api.stage(id, { paths }))
  }

  async unstageAll(): Promise<GitActionResult> {
    return this.perform('unstage-all', id => this.api.unstage(id, { all: true }))
  }

  async unstage(paths: readonly string[]): Promise<GitActionResult> {
    return this.perform('unstage', id => this.api.unstage(id, { paths }))
  }

  async discard(paths: readonly string[]): Promise<GitActionResult> {
    return this.perform('discard', id => this.api.discard(id, { paths }))
  }

  async commit(message: string): Promise<GitActionResult> {
    return this.perform('commit', id => this.api.commit(id, { message }))
  }

  async switchBranch(name: string): Promise<GitActionResult> {
    return this.perform(`switch:${name}`, id => this.api.switchBranch(id, { name }))
  }

  async createBranch(name: string): Promise<GitActionResult> {
    return this.perform('create-branch', id => this.api.createBranch(id, { name }))
  }

  async mergeBranch(name: string): Promise<GitActionResult> {
    return this.perform(`merge:${name}`, id => this.api.mergeBranch(id, { name }))
  }

  async abortMerge(): Promise<GitActionResult> {
    return this.perform('abort-merge', id => this.api.abortMerge(id))
  }

  async fetch(): Promise<GitActionResult> {
    return this.perform('fetch', id => this.api.fetch(id))
  }

  async pull(): Promise<GitActionResult> {
    return this.perform('pull', id => this.api.pull(id))
  }

  async push(): Promise<GitActionResult> {
    return this.perform('push', id => this.api.push(id))
  }

  async publish(): Promise<GitActionResult> {
    return this.perform('publish', id => this.api.publish(id, {}))
  }

  private async perform(label: string, operation: (workspaceId: string) => Promise<GitActionResult>): Promise<GitActionResult> {
    const workspace = this.state.workspace
    if (workspace === null) return actionFailure('未选择工作区')
    if (this.state.busy !== null) return actionFailure('另一个 Git 操作正在进行中')
    const generation = ++this.actionGeneration
    this.setState({ busy: label, actionError: null })
    let result: GitActionResult
    try {
      result = await operation(workspace.workspaceId)
    } catch (error: unknown) {
      result = actionFailure(errorMessage(error))
    }
    if (this.disposed || generation !== this.actionGeneration || this.state.workspace?.workspaceId !== workspace.workspaceId) {
      return result
    }
    if (!result.ok) this.setState({ busy: null, actionError: result.error?.message ?? 'Git 操作失败' })
    else this.setState({ busy: null, actionError: null })
    await this.refreshSnapshot()
    if (this.started && this.state.preferences.tab === 'graph' && this.state.workspace?.workspaceId === workspace.workspaceId) {
      await this.loadGraph(true)
    }
    return result
  }

  private setWorkspace(next: GitWorkspace | null): void {
    if (this.disposed) return
    const previous = this.state.workspace
    if (previous?.workspaceId === next?.workspaceId && previous?.title === next?.title && previous?.path === next?.path) return
    this.snapshotGeneration += 1
    this.graphGeneration += 1
    this.diffGeneration += 1
    this.actionGeneration += 1
    this.snapshotAbort.current?.abort()
    this.graphAbort.current?.abort()
    this.diffAbort.current?.abort()
    this.setState({
      workspace: next,
      snapshot: null,
      snapshotLoading: next !== null,
      snapshotError: null,
      graph: null,
      graphLoading: false,
      graphError: null,
      busy: null,
      actionError: null,
      diff: null,
    })
    if (next !== null) {
      void this.refreshSnapshot()
      if (this.started && this.state.preferences.tab === 'graph') void this.loadGraph(true)
    }
  }

  private updatePreferences(preferences: GitDockPreferences): void {
    this.setState({ preferences })
    writePreferences(this.storage, preferences)
  }

  private setState(patch: Partial<GitWorkflowState>): void {
    if (this.disposed) return
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}
