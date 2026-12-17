import { describe, expect, test } from 'bun:test'
import type { GitCommit } from '../src/types.ts'
import { parseDiffLines } from '../src/client/diff-lines.ts'
import { layoutGraph } from '../src/client/graph-layout.ts'
import {
  MAX_DOCK_HEIGHT, PREFERENCES_KEY, clampDockHeight, readPreferences, writePreferences, type PreferenceStorage,
} from '../src/client/preferences.ts'
import {
  ActiveWorkspaceTracker, type PanelInfoObserver, type RetainInfoLike, type SessionsService, type WorkspaceItem,
  type WorkspaceListObserver,
} from '../src/client/workspace-tracker.ts'

function observable<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set: (next: T) => {
      value = next
      for (const listener of listeners) listener()
    },
  }
}

function workspace(workspaceId: string, sessionIds: readonly string[], createdAt = '2026-01-01T00:00:00Z'): WorkspaceItem {
  return { workspaceId, title: workspaceId, path: `/workspace/${workspaceId}`, sessionIds, createdAt }
}

function trackerFixture() {
  const workspaces = observable<{ items: readonly WorkspaceItem[] }>({ items: [] })
  const sessions = observable<{ byId: Readonly<Record<string, { id: string; updatedAt: number } | undefined>> }>({ byId: {} })
  const retain = new Map<string, ReturnType<typeof observable<RetainInfoLike>>>()
  const service: SessionsService = {
    list: sessions,
    retainInfo: (sessionId) => {
      let source = retain.get(sessionId)
      if (source === undefined) {
        source = observable<RetainInfoLike>({ retainedBy: {} })
        retain.set(sessionId, source)
      }
      return source
    },
  }
  const panelInfo = observable<{ activePanelId: string | null }>({ activePanelId: null })
  const tracker = new ActiveWorkspaceTracker(workspaces, service, panelInfo)
  return { tracker, workspaces, sessions, retain, panelInfo }
}

describe('Graph layout', () => {
  test('assigns lanes to a merge and keeps drawing edges for both parents', () => {
    const commits: GitCommit[] = [
      { hash: 'a', shortHash: 'a', parents: ['b', 'c'], author: 'A', authorEmail: '', authoredAt: '', subject: 'merge', decorations: ['HEAD -> main'] },
      { hash: 'b', shortHash: 'b', parents: ['d'], author: 'A', authorEmail: '', authoredAt: '', subject: 'main', decorations: [] },
      { hash: 'c', shortHash: 'c', parents: ['d'], author: 'A', authorEmail: '', authoredAt: '', subject: 'side', decorations: [] },
      { hash: 'd', shortHash: 'd', parents: [], author: 'A', authorEmail: '', authoredAt: '', subject: 'root', decorations: [] },
    ]
    const layout = layoutGraph(commits)
    expect(layout.rows).toHaveLength(4)
    expect(layout.rows[0]?.lane).toBe(0)
    expect(layout.rows[1]?.lane).toBe(0)
    expect(layout.rows[2]?.lane).toBe(1)
    expect(layout.rows[3]?.lane).toBe(0)
    expect(layout.rows[0]?.edges.some(edge => edge.path.includes('C'))).toBe(true)
    expect(layout.rows.flatMap(row => row.edges).length).toBeGreaterThan(4)
    expect(layout.width).toBeGreaterThan(20)
  })

  test('handles a linear history and starting a fresh head', () => {
    const commit = (hash: string, parents: string[]): GitCommit => ({
      hash, shortHash: hash, parents, author: '', authorEmail: '', authoredAt: '', subject: hash, decorations: [],
    })
    const linear = layoutGraph([commit('b', ['a']), commit('a', [])])
    expect(linear.rows.every(row => row.lane === 0)).toBe(true)
    expect(linear.rows[0]?.edges.some(edge => edge.path.includes('V 42'))).toBe(true)
  })
})

describe('Diff display parsing', () => {
  test('tracks old and new line numbers across context, removals and additions', () => {
    const lines = parseDiffLines([
      'diff --git a/a.txt b/a.txt',
      '--- a/a.txt',
      '+++ b/a.txt',
      '@@ -1,2 +1,2 @@',
      ' one',
      '-old',
      '+new',
    ].join('\n') + '\n')
    expect(lines).toEqual([
      { kind: 'hunk', oldLine: null, newLine: null, text: '@@ -1,2 +1,2 @@' },
      { kind: 'context', oldLine: 1, newLine: 1, text: 'one' },
      { kind: 'del', oldLine: 2, newLine: null, text: 'old' },
      { kind: 'add', oldLine: null, newLine: 2, text: 'new' },
    ])
  })
})

describe('Dock preferences', () => {
  test('clamps heights and round-trips valid preferences', () => {
    expect(clampDockHeight(1)).toBe(120)
    expect(clampDockHeight(9999)).toBe(MAX_DOCK_HEIGHT)
    const values = new Map<string, string>()
    const storage: PreferenceStorage = {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    }
    expect(readPreferences(storage)).toEqual({ collapsed: false, height: 260, tab: 'changes' })
    writePreferences(storage, { collapsed: true, height: 9999, tab: 'graph' })
    expect(readPreferences(storage)).toEqual({ collapsed: true, height: MAX_DOCK_HEIGHT, tab: 'graph' })
    expect(values.has(PREFERENCES_KEY)).toBe(true)
    values.set(PREFERENCES_KEY, '{broken')
    expect(readPreferences(storage).tab).toBe('changes')
  })
})

describe('Active workspace tracker', () => {
  test('follows main-view retention, workspace switches and recent fallback', () => {
    const { tracker, workspaces, sessions, retain, panelInfo } = trackerFixture()
    tracker.start()
    expect(tracker.getSnapshot()).toBeNull()
    workspaces.set({ items: [workspace('A', ['a1']), workspace('B', ['b1'])] })
    sessions.set({ byId: { a1: { id: 'a1', updatedAt: 10 }, b1: { id: 'b1', updatedAt: 20 } } })
    expect(tracker.getSnapshot()?.workspaceId).toBe('B')
    retain.get('a1')?.set({ retainedBy: { mainView: 1 } })
    expect(tracker.getSnapshot()?.workspaceId).toBe('A')

    panelInfo.set({ activePanelId: 'plugins' })
    retain.get('a1')?.set({ retainedBy: {} })
    expect(tracker.getSnapshot()?.workspaceId).toBe('A')

    panelInfo.set({ activePanelId: null })
    expect(tracker.getSnapshot()?.workspaceId).toBe('B')
    tracker.dispose()
  })
})
