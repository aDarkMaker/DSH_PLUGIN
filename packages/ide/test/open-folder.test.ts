import { describe, expect, test } from 'bun:test'
import {
  addRecentFolder, MAX_RECENT_FOLDERS, openFolderInNewWindow, parseRecentFolders, sameFolderPath,
} from '../src/client/open-folder.ts'

describe('IDE open folder workflow', () => {
  test('creates or reuses a workspace, connects its session, then opens a window', async () => {
    const calls: string[] = []
    const outcome = await openFolderInNewWindow('/tmp/project one', {
      createWorkspace: async path => {
        calls.push(`create:${path}`)
        return { workspaceId: 'workspace-1' }
      },
      connectWorkspace: async workspaceId => {
        calls.push(`connect:${workspaceId}`)
        return 'session-1'
      },
      openWindow: async sessionId => {
        calls.push(`open:${sessionId}`)
        return { ok: true, value: { opened: true } }
      },
    })
    expect(outcome).toEqual({ ok: true, workspaceId: 'workspace-1', sessionId: 'session-1' })
    expect(calls).toEqual(['create:/tmp/project one', 'connect:workspace-1', 'open:session-1'])
  })

  test('stops at the failing step and reports the error', async () => {
    const calls: string[] = []
    const outcome = await openFolderInNewWindow('/tmp/project', {
      createWorkspace: async () => {
        calls.push('create')
        return { workspaceId: 'workspace-1' }
      },
      connectWorkspace: async () => {
        calls.push('connect')
        throw new Error('workspace unavailable')
      },
      openWindow: async () => {
        calls.push('open')
        return { ok: true, value: { opened: true } }
      },
    })
    expect(outcome).toEqual({ ok: false, error: 'workspace unavailable' })
    expect(calls).toEqual(['create', 'connect'])
  })

  test('reports a native window failure without reporting success', async () => {
    const outcome = await openFolderInNewWindow('/tmp/project', {
      createWorkspace: async () => ({ workspaceId: 'workspace-1' }),
      connectWorkspace: async () => 'session-1',
      openWindow: async () => ({ ok: false, error: { message: 'window unavailable' } }),
    })
    expect(outcome).toEqual({ ok: false, error: 'window unavailable' })
  })
})

describe('IDE recent folders', () => {
  test('normalizes Windows path comparisons but preserves case-sensitive POSIX paths', () => {
    expect(sameFolderPath('C:\\Work\\Project\\', 'c:/work/project')).toBe(true)
    expect(sameFolderPath('/Work/Project/', '/Work/Project')).toBe(true)
    expect(sameFolderPath('/Work/Project', '/work/project')).toBe(false)
    expect(sameFolderPath('/', '////')).toBe(true)
  })

  test('parses valid unique recent paths and rejects malformed values', () => {
    expect(parseRecentFolders(null)).toEqual([])
    expect(parseRecentFolders('{')).toEqual([])
    expect(parseRecentFolders(JSON.stringify(['/a', 3, '', '/a/', '/b']))).toEqual(['/a', '/b'])
  })

  test('moves an existing folder to the front and caps the history', () => {
    let recent: readonly string[] = []
    for (let index = 0; index < MAX_RECENT_FOLDERS + 2; index += 1) recent = addRecentFolder(recent, `/project-${index}`)
    expect(recent).toHaveLength(MAX_RECENT_FOLDERS)
    expect(recent[0]).toBe(`/project-${MAX_RECENT_FOLDERS + 1}`)
    expect(addRecentFolder(recent, '/project-4')[0]).toBe('/project-4')
    expect(addRecentFolder(recent, '/project-4')).toHaveLength(MAX_RECENT_FOLDERS)
  })
})
