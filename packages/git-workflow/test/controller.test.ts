import { describe, expect, test } from 'bun:test'
import type { GitSnapshot } from '../src/types.ts'
import type { GitWorkflowApi } from '../src/client/api.ts'
import { GitWorkflowController } from '../src/client/controller.ts'
import type { ActiveWorkspaceTracker, GitWorkspace } from '../src/client/workspace-tracker.ts'

function snapshot(workspaceId: string): GitSnapshot {
  return {
    state: 'ok',
    workspaceId,
    changes: [],
    branches: [],
    remotes: [],
    merge: { inProgress: false },
    truncated: false,
    fetchedAt: 0,
  }
}

function trackerFixture() {
  let value: GitWorkspace | null = null
  const listeners = new Set<() => void>()
  const tracker = {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    start: () => {},
    dispose: () => {},
  } as unknown as ActiveWorkspaceTracker
  return {
    tracker,
    set: (next: GitWorkspace | null) => {
      value = next
      for (const listener of listeners) listener()
    },
  }
}

describe('Git workflow controller', () => {
  test('drops a stale snapshot response after the workspace changes', async () => {
    const { tracker, set } = trackerFixture()
    const pending = new Map<string, { resolve: (value: GitSnapshot) => void; signal: AbortSignal }>()
    const api = {
      snapshot: (workspaceId: string, signal: AbortSignal) => new Promise<GitSnapshot>((resolve) => {
        pending.set(workspaceId, { resolve, signal })
      }),
    } as unknown as GitWorkflowApi
    const controller = new GitWorkflowController(api, tracker, undefined)
    controller.start()
    set({ workspaceId: 'A', title: 'A', path: '/A' })
    const first = pending.get('A')
    expect(first).toBeDefined()
    set({ workspaceId: 'B', title: 'B', path: '/B' })
    expect(first?.signal.aborted).toBe(true)
    expect(controller.getSnapshot().workspace?.workspaceId).toBe('B')
    first?.resolve(snapshot('A'))
    await Promise.resolve()
    expect(controller.getSnapshot().snapshot).toBeNull()
    const second = pending.get('B')
    second?.resolve(snapshot('B'))
    await Promise.resolve()
    expect(controller.getSnapshot().snapshot?.workspaceId).toBe('B')
    controller.dispose()
  })
})
