import type { IdeWindowOutcome } from '../types.ts'

export interface DirectoryFlowOwnerProps {
  readonly open: boolean
  readonly busy: boolean
  readonly onPicked: (path: string) => void
  readonly onCancel: () => void
  readonly onError: (message: string) => void
}

export interface OpenFolderServices {
  readonly createWorkspace: (path: string) => Promise<{ readonly workspaceId: string }>
  readonly connectWorkspace: (workspaceId: string) => Promise<string>
  readonly openWindow: (sessionId: string) => Promise<
    | { readonly ok: true; readonly value: IdeWindowOutcome }
    | { readonly ok: false; readonly error: { readonly message: string } }
  >
}

export type OpenFolderOutcome =
  | { readonly ok: true; readonly workspaceId: string; readonly sessionId: string }
  | { readonly ok: false; readonly error: string }

export const RECENT_FOLDERS_STORAGE_KEY = 'gps-ide.recent-folders.v1'
export const MAX_RECENT_FOLDERS = 6

function readableError(error: unknown): string {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return 'Unknown workspace error.'
}

export function sameFolderPath(left: string, right: string): boolean {
  const normalized = (value: string): string => {
    const slash = value.trim().replaceAll('\\', '/')
    if (/^\/+$/.test(slash)) return '/'
    const stripped = slash.replace(/\/+$/, '')
    return /^[a-zA-Z]:\//.test(stripped) ? stripped.toLowerCase() : stripped
  }
  return normalized(left) === normalized(right)
}

export async function openFolderInNewWindow(path: string, services: OpenFolderServices): Promise<OpenFolderOutcome> {
  const target = path.trim()
  if (target === '') return { ok: false, error: 'Choose a folder first.' }
  try {
    const workspace = await services.createWorkspace(target)
    if (workspace.workspaceId === '') return { ok: false, error: 'The workspace has no identifier.' }
    const sessionId = await services.connectWorkspace(workspace.workspaceId)
    if (sessionId === '') return { ok: false, error: 'The workspace has no Session.' }
    const opened = await services.openWindow(sessionId)
    if (!opened.ok) return { ok: false, error: opened.error.message }
    return { ok: true, workspaceId: workspace.workspaceId, sessionId }
  } catch (error) {
    return { ok: false, error: readableError(error) }
  }
}

export function parseRecentFolders(raw: string | null): readonly string[] {
  if (raw === null) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    const result: string[] = []
    for (const item of value) {
      if (typeof item !== 'string') continue
      const path = item.trim()
      if (path === '' || path.length > 4096 || path.includes('\0')) continue
      if (result.some(existing => sameFolderPath(existing, path))) continue
      result.push(path)
      if (result.length === MAX_RECENT_FOLDERS) break
    }
    return result
  } catch {
    return []
  }
}

export function addRecentFolder(recent: readonly string[], path: string): readonly string[] {
  const value = path.trim()
  if (value === '' || value.length > 4096 || value.includes('\0')) return recent
  return [value, ...recent.filter(existing => !sameFolderPath(existing, value))].slice(0, MAX_RECENT_FOLDERS)
}
