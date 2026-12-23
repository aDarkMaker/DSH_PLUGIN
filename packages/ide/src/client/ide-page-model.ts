import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { IdeEntry, IdeTarget } from '../types.ts'
import type { WorkspaceListObserver } from './session-tracker.ts'
import { PANEL_HEIGHT_STORAGE_KEY, clampPanelHeight, defaultPanelHeight } from './panel-size.ts'
import type { TerminalViewHandle } from './terminal-api.ts'

export type Translate = (key: string) => string

export interface TextBuffer {
  readonly kind: 'text'
  readonly content: string
  readonly saved: string
  readonly version: string
  readonly eol: 'lf' | 'crlf' | 'none'
  readonly size?: number
  readonly saving?: boolean
  readonly saveError?: string | null
  readonly conflict?: boolean
  readonly changedLines: readonly number[]
  readonly viewMode?: 'source' | 'preview'
}

export interface StatusBuffer {
  readonly kind: 'loading' | 'binary' | 'too-large' | 'error'
  readonly message?: string
  readonly size?: number
}

export type BufferState = TextBuffer | StatusBuffer

export interface UiState {
  readonly target: IdeTarget | null
  readonly targetLoading: boolean
  readonly targetError: string | null
  readonly expanded: readonly string[]
  readonly dirEntries: Readonly<Record<string, readonly IdeEntry[]>>
  readonly dirLoading: Readonly<Record<string, boolean>>
  readonly dirErrors: Readonly<Record<string, string>>
  readonly tabs: readonly string[]
  readonly active: string | null
  readonly files: Readonly<Record<string, BufferState>>
}

export interface QuickOpenState {
  readonly status: 'loading' | 'ready' | 'error'
  readonly paths: readonly string[]
  readonly truncated: boolean
  readonly query: string
  readonly index: number
  readonly message?: string
}

export interface DialogAction {
  readonly label: string
  readonly tone?: 'primary' | 'danger'
  readonly run: () => void | boolean | Promise<void | boolean>
}

export interface ConfirmDialogState {
  readonly message: string
  readonly title?: string
  readonly actions: readonly DialogAction[]
}

export const CACHE = new Map<string, UiState>()

export function emptyUi(): UiState {
  return {
    target: null,
    targetLoading: true,
    targetError: null,
    expanded: [''],
    dirEntries: {},
    dirLoading: {},
    dirErrors: {},
    tabs: [],
    active: null,
    files: {},
  }
}

export function loadingBuffer(): StatusBuffer {
  return { kind: 'loading' }
}

export function normalizeLf(content: string): string {
  return content.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

export function relativeDirs(path: string): string[] {
  const parts = path.split('/').filter(Boolean)
  const result: string[] = []
  for (let index = 0; index < parts.length - 1; index += 1) result.push(parts.slice(0, index + 1).join('/'))
  return result
}

export function parentDirectory(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

export function replacePathPrefix(path: string, from: string, to: string): string {
  if (path === from) return to
  return path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : path
}

export function isPathInside(path: string, parent: string): boolean {
  return path === parent || path.startsWith(`${parent}/`)
}

export function cleanEditorPath(input: string): string {
  return input.trim().replaceAll('\\', '/').replace(/^\/+/, '').replace(/\/+$/, '')
}

const TERMINAL_TAB_ID = 'ide-terminal'
export const NO_CHANGED_LINES: readonly number[] = []

export interface TerminalTabMeta {
  readonly id: string
  readonly key: string
  readonly contentId: string
}

export interface TerminalTab extends TerminalTabMeta {
  readonly view: TerminalViewHandle
  readonly label: string
}

const TERMINAL_TABS_STORAGE_PREFIX = 'dsh.ide.terminals.'

export function storedTerminalTabs(sessionId: string): TerminalTabMeta[] {
  try {
    const stored = localStorage.getItem(`${TERMINAL_TABS_STORAGE_PREFIX}${sessionId}`)
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored)
      if (!Array.isArray(parsed)) return []
      const seen = new Set<string>()
      const result: TerminalTabMeta[] = []
      for (const item of parsed) {
        if (typeof item !== 'object' || item === null) continue
        const value = item as Record<string, unknown>
        if (typeof value.id !== 'string' || typeof value.key !== 'string' || typeof value.contentId !== 'string') continue
        if (value.id === '' || value.key === '' || value.contentId === '' || seen.has(value.id)) continue
        seen.add(value.id)
        result.push({ id: value.id, key: value.key, contentId: value.contentId })
      }
      return result
    }
    const legacy = localStorage.getItem(`dsh.ide.terminal.content.${sessionId}`)
    if (legacy !== null && legacy !== '') {
      return [{ id: 'default', key: TERMINAL_TAB_ID, contentId: legacy }]
    }
  } catch {}
  return []
}

export function rememberTerminalTabs(sessionId: string, tabs: readonly TerminalTabMeta[]): void {
  try {
    localStorage.setItem(`${TERMINAL_TABS_STORAGE_PREFIX}${sessionId}`, JSON.stringify(tabs.map(({ id, key, contentId }) => ({
      id, key, contentId,
    }))))
  } catch {}
}

export function freshTerminalTab(sessionId: string): TerminalTabMeta {
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  return {
    id,
    key: `ide-terminal:${id}`,
    contentId: `ide-terminal:${sessionId}:${id}`,
  }
}

export function workspaceTitleFor(workspaces: WorkspaceListObserver, sessionId: string): string {
  for (const workspace of workspaces.getSnapshot().items) {
    if (workspace.sessionIds.includes(sessionId)) return workspace.title
  }
  return ''
}

export function storedPanelHeight(): number {
  let stored: number | null = null
  try {
    const raw = window.localStorage.getItem(PANEL_HEIGHT_STORAGE_KEY)
    if (raw !== null) {
      const parsed = Number(raw)
      if (Number.isFinite(parsed)) stored = parsed
    }
  } catch {
    stored = null
  }
  return stored === null ? defaultPanelHeight(window.innerHeight) : clampPanelHeight(stored, window.innerHeight)
}

export function recentStorageKey(sessionId: string): string {
  return `gps-ide.quick-recent.${sessionId}`
}

export function storedRecentFiles(sessionId: string): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(recentStorageKey(sessionId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 12) : []
  } catch {
    return []
  }
}

export function trapDialogFocus(event: ReactKeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') return
  const dialog = event.currentTarget.querySelector<HTMLElement>('.gps-ide-dialog')
  if (dialog === null) return
  const items = [...dialog.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
  )].filter(item => item.getAttribute('aria-hidden') !== 'true')
  if (items.length === 0) {
    event.preventDefault()
    dialog.focus()
    return
  }
  const first = items[0]!
  const last = items[items.length - 1]!
  const active = document.activeElement
  if (event.shiftKey ? active === first || !dialog.contains(active) : active === last || !dialog.contains(active)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target.focus()
  }
}
