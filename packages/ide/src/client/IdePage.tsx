import {
  useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
  type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactElement,
} from 'react'
import type { IdeEntry, IdeTarget, IdeTypecheckResult } from '../types.ts'
import type { WorkspaceListObserver } from './session-tracker.ts'
import type { ProfileRemote } from './profile-view.tsx'
import type { CodeIdeRemote } from './api.ts'
import { changedLineNumbers } from './change-lines.ts'
import { WorkspaceWatchSet, type WorkspaceFilesRemoteService } from './file-watch.ts'
import { FileTree, type TreeDraft } from './FileTree.tsx'
import { ExplorerMenu, type ExplorerMenuState } from './ExplorerMenu.tsx'
import { TabMenu, type TabMenuCommand, type TabMenuState } from './TabMenu.tsx'
import { nextActiveTab, tabCloseTargets } from './tab-actions.ts'
import { CodeEditor } from './CodeEditor.tsx'
import { FileIcon } from './FileIcon.tsx'
import { SearchPanel } from './SearchPanel.tsx'
import {
  definitionHoverInfo, resolveDefinitionAt, type DefinitionFiles, type DefinitionHoverInfo,
} from './definition.ts'
import { fuzzyRanges, orderQuickFiles, scoreFile } from './file-search.ts'
import { PreviewPane, defaultPreviewMode, previewKindFor } from './PreviewPane.tsx'
import { EnvironmentStatusBar } from './EnvironmentStatus.tsx'
import { NoticeToast } from './NoticeToast.tsx'
import { WorkspaceFolderMenu } from './WorkspaceFolderMenu.tsx'
import {
  addRecentFolder, openFolderInNewWindow, parseRecentFolders, RECENT_FOLDERS_STORAGE_KEY, sameFolderPath,
  type OpenFolderServices,
} from './open-folder.ts'
import {
  NOTIFICATION_SETTINGS_STORAGE_KEY, parseNotificationSettings, type IdeNotice, type NotificationSettings, type NoticeTone,
} from './notifications.ts'
import { moveDestination, moveTargetBlock } from './tree-move.ts'
import { fileLanguageKey } from './language.ts'
import { ideUiStorageKey, parseIdeUiRestore } from './ui-restore.ts'
import {
  getIdeImagePreviewContributions, ideImagePreviewFor, subscribeIdeImagePreviewContributions,
} from './preview-extension-api.ts'
import {
  editorCommandMatchesShortcut, getIdeEditorContributions, subscribeIdeEditorContributions, type IdeEditorCommand,
} from './editor-extension-api.ts'
import {
  IdeBottomPanel, type IdeConsoleEntry, type IdePanelTab, type IdePortsView,
} from './IdeBottomPanel.tsx'
import { TREE_CLOSE_MS } from './motion.ts'
import {
  PANEL_HEIGHT_STORAGE_KEY, PANEL_MIN_HEIGHT, clampPanelHeight, defaultPanelHeight, panelMaxHeight,
} from './panel-size.ts'
import { workspaceFolderName } from './workspace-name.ts'
import { workspacePath } from './workspace-path.ts'
import { ProfileChip, profileBackgroundStyle, useProfileSkin } from './profile-view.tsx'
import type {
  SidebarRightService, TerminalViewHandle, WebTerminalsService,
} from './terminal-api.ts'
import cssText from './styles.css'

type Translate = (key: string) => string

interface TextBuffer {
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

interface StatusBuffer {
  readonly kind: 'loading' | 'binary' | 'too-large' | 'error'
  readonly message?: string
  readonly size?: number
}

type BufferState = TextBuffer | StatusBuffer

interface UiState {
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

interface QuickOpenState {
  readonly status: 'loading' | 'ready' | 'error'
  readonly paths: readonly string[]
  readonly truncated: boolean
  readonly query: string
  readonly index: number
  readonly message?: string
}

interface DialogAction {
  readonly label: string
  readonly tone?: 'primary' | 'danger'
  readonly run: () => void | boolean | Promise<void | boolean>
}

interface ConfirmDialogState {
  readonly message: string
  readonly title?: string
  readonly actions: readonly DialogAction[]
}

const CACHE = new Map<string, UiState>()

function emptyUi(): UiState {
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

function loadingBuffer(): StatusBuffer {
  return { kind: 'loading' }
}

function normalizeLf(content: string): string {
  return content.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

function ancestorDirs(path: string): string[] {
  const parts = path.split('/').filter(Boolean)
  const result: string[] = []
  for (let index = 1; index < parts.length; index += 1) result.push(parts.slice(0, index).join('/'))
  return result
}

function relativeDirs(path: string): string[] {
  const parts = path.split('/').filter(Boolean)
  const result: string[] = []
  for (let index = 0; index < parts.length - 1; index += 1) result.push(parts.slice(0, index + 1).join('/'))
  return result
}

function parentDirectory(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

function replacePathPrefix(path: string, from: string, to: string): string {
  if (path === from) return to
  return path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : path
}

function isPathInside(path: string, parent: string): boolean {
  return path === parent || path.startsWith(`${parent}/`)
}

function cleanEditorPath(input: string): string {
  return input.trim().replaceAll('\\', '/').replace(/^\/+/, '').replace(/\/+$/, '')
}

const TERMINAL_TAB_ID = 'ide-terminal'
const NO_CHANGED_LINES: readonly number[] = []

interface TerminalTabMeta {
  readonly id: string
  readonly key: string
  readonly contentId: string
}

interface TerminalTab extends TerminalTabMeta {
  readonly view: TerminalViewHandle
  readonly label: string
}

const TERMINAL_TABS_STORAGE_PREFIX = 'dsh.ide.terminals.'

function storedTerminalTabs(sessionId: string): TerminalTabMeta[] {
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

function rememberTerminalTabs(sessionId: string, tabs: readonly TerminalTabMeta[]): void {
  try {
    localStorage.setItem(`${TERMINAL_TABS_STORAGE_PREFIX}${sessionId}`, JSON.stringify(tabs.map(({ id, key, contentId }) => ({
      id, key, contentId,
    }))))
  } catch {}
}

function freshTerminalTab(sessionId: string): TerminalTabMeta {
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  return {
    id,
    key: `ide-terminal:${id}`,
    contentId: `ide-terminal:${sessionId}:${id}`,
  }
}

export interface IdePageProps {
  readonly api: CodeIdeRemote
  readonly t: Translate
  readonly terminals: WebTerminalsService
  readonly sidebarRight: SidebarRightService
  readonly sessionId: string
  readonly visible: boolean
  readonly watchRemote: WorkspaceFilesRemoteService
  readonly workspaces: WorkspaceListObserver
  readonly profileRemote: ProfileRemote | undefined
  readonly folderServices: OpenFolderServices
}

function workspaceTitleFor(workspaces: WorkspaceListObserver, sessionId: string): string {
  for (const workspace of workspaces.getSnapshot().items) {
    if (workspace.sessionIds.includes(sessionId)) return workspace.title
  }
  return ''
}

function storedPanelHeight(): number {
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

function recentStorageKey(sessionId: string): string {
  return `gps-ide.quick-recent.${sessionId}`
}

function storedRecentFiles(sessionId: string): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(recentStorageKey(sessionId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 12) : []
  } catch {
    return []
  }
}

function trapDialogFocus(event: ReactKeyboardEvent<HTMLElement>): void {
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

function FuzzyText({ text, query }: { readonly text: string; readonly query: string }): ReactElement {
  const ranges = fuzzyRanges(text, query)
  if (ranges.length === 0) return <>{text}</>
  const parts: ReactElement[] = []
  let cursor = 0
  ranges.forEach((range, index) => {
    if (range.start > cursor) parts.push(<span key={`gap-${index}`}>{text.slice(cursor, range.start)}</span>)
    parts.push(<mark key={`hit-${index}`}>{text.slice(range.start, range.end)}</mark>)
    cursor = range.end
  })
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>)
  return <>{parts}</>
}

export function IdePage({
  api, t, terminals, sidebarRight, sessionId, visible, watchRemote, workspaces, profileRemote, folderServices,
}: IdePageProps): ReactElement {
  const subscribeWorkspaces = useCallback(
    (listener: () => void) => workspaces.subscribe(listener),
    [workspaces],
  )
  const getWorkspaceTitle = useCallback(
    () => workspaceTitleFor(workspaces, sessionId),
    [sessionId, workspaces],
  )
  const workspaceTitle = useSyncExternalStore(subscribeWorkspaces, getWorkspaceTitle)
  if (sessionId === '') {
    return (
      <div className="gps-ide gps-ide-emptyPage">
        <style>{cssText}</style>
        <div className="gps-ide-emptyMark">{'</>'}</div>
        <div className="gps-ide-emptyTitle">{t('noSession')}</div>
      </div>
    )
  }
  return (
    <IdeWorkspace
      key={sessionId}
      api={api}
      sessionId={sessionId}
      workspaceTitle={workspaceTitle}
      visible={visible}
      watchRemote={watchRemote}
      t={t}
      terminals={terminals}
      sidebarRight={sidebarRight}
      profileRemote={profileRemote}
      folderServices={folderServices}
    />
  )
}

interface IdeWorkspaceProps {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly workspaceTitle: string
  readonly visible: boolean
  readonly watchRemote: WorkspaceFilesRemoteService
  readonly t: Translate
  readonly terminals: WebTerminalsService
  readonly sidebarRight: SidebarRightService
  readonly profileRemote: ProfileRemote | undefined
  readonly folderServices: OpenFolderServices
}

function IdeWorkspace({
  api, sessionId, workspaceTitle, visible, watchRemote, t, terminals, sidebarRight, profileRemote, folderServices,
}: IdeWorkspaceProps): ReactElement {
  const [state, setState] = useState<UiState>(() => CACHE.get(sessionId) ?? emptyUi())
  const stateRef = useRef(state)
  stateRef.current = state
  const [notice, setNotice] = useState<IdeNotice | null>(null)
  const noticeId = useRef(0)
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => {
    try {
      return parseNotificationSettings(window.localStorage.getItem(NOTIFICATION_SETTINGS_STORAGE_KEY))
    } catch {
      return parseNotificationSettings(null)
    }
  })
  const notificationSettingsRef = useRef(notificationSettings)
  notificationSettingsRef.current = notificationSettings
  const [recentFolders, setRecentFolders] = useState<readonly string[]>(() => {
    try {
      return parseRecentFolders(window.localStorage.getItem(RECENT_FOLDERS_STORAGE_KEY))
    } catch {
      return []
    }
  })
  const [folderFlow, setFolderFlow] = useState<{ readonly busy: boolean } | null>(null)
  const [cursor, setCursor] = useState<{ readonly line: number; readonly column: number } | null>(null)
  const [targetAttempt, setTargetAttempt] = useState(0)
  const [quick, setQuick] = useState<QuickOpenState | null>(null)
  const [recentFiles, setRecentFiles] = useState<readonly string[]>(() => storedRecentFiles(sessionId))
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [typecheckDialogOpen, setTypecheckDialogOpen] = useState(false)
  const [sidebarSearchOpen, setSidebarSearchOpen] = useState(false)
  const [searchFocusSignal, setSearchFocusSignal] = useState(0)
  const [reveal, setReveal] = useState<{ readonly path: string; readonly line: number; readonly column: number; readonly token: number } | null>(null)
  const revealToken = useRef(0)
  const [checkSignal, setCheckSignal] = useState(0)
  const [environmentSignal, setEnvironmentSignal] = useState(0)
  const editorContributions = useSyncExternalStore(subscribeIdeEditorContributions, getIdeEditorContributions, getIdeEditorContributions)
  const imagePreviewContributions = useSyncExternalStore(
    subscribeIdeImagePreviewContributions,
    getIdeImagePreviewContributions,
    getIdeImagePreviewContributions,
  )
  const [problems, setProblems] = useState<IdeTypecheckResult | null>(null)
  const [uiHydrated, setUiHydrated] = useState(false)
  const restoreAttempted = useRef(false)
  const [treeMenu, setTreeMenu] = useState<ExplorerMenuState | null>(null)
  const [tabMenu, setTabMenu] = useState<TabMenuState | null>(null)
  const [selectedDirectory, setSelectedDirectory] = useState('')
  const selectedDirectoryRef = useRef(selectedDirectory)
  selectedDirectoryRef.current = selectedDirectory
  const [draft, setDraft] = useState<TreeDraft | null>(null)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const [focusMode, setFocusMode] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelTab, setPanelTab] = useState<IdePanelTab>('terminal')
  const [panelHeight, setPanelHeight] = useState(storedPanelHeight)
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight)
  const panelDock = useRef<HTMLDivElement | null>(null)
  const panelResizeCleanup = useRef<(() => void) | null>(null)
  const [terminalTabs, setTerminalTabs] = useState<readonly TerminalTab[]>([])
  const [activeTerminalId, setActiveTerminalId] = useState<string | null>(null)
  const [terminalHydrated, setTerminalHydrated] = useState(false)
  const terminalOrdinal = useRef(0)
  const [consoleEntries, setConsoleEntries] = useState<readonly IdeConsoleEntry[]>([])
  const consoleId = useRef(0)
  const [ports, setPorts] = useState<IdePortsView>({ status: 'idle', items: [] })
  const portsToken = useRef(0)
  const [closingDirs, setClosingDirs] = useState<readonly string[]>([])
  const closingTimers = useRef(new Map<string, number>())
  const profileSkin = useProfileSkin(profileRemote)
  const profileBackground = profileBackgroundStyle(profileSkin)
  const quickToken = useRef(0)
  const quickCache = useRef<{ readonly sessionId: string; readonly paths: readonly string[]; readonly truncated: boolean; readonly at: number } | null>(null)
  const tabsRef = useRef<HTMLDivElement | null>(null)
  const dialogOpener = useRef<HTMLElement | null>(null)
  const dialogOpen = confirmDialog !== null
  useEffect(() => {
    const onFocusIn = (event: FocusEvent): void => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest('.gps-ide-dialog') === null) dialogOpener.current = target
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [])
  useEffect(() => {
    if (dialogOpen) return
    const opener = dialogOpener.current
    if (opener !== null && opener.isConnected) opener.focus()
    dialogOpener.current = null
  }, [dialogOpen])
  useEffect(() => {
    const container = tabsRef.current
    const active = container?.querySelector<HTMLElement>('.gps-ide-tab.is-active')
    if (container === null || active === undefined || active === null) return
    const left = active.offsetLeft
    const right = left + active.offsetWidth
    if (left < container.scrollLeft) container.scrollLeft = left
    else if (right > container.scrollLeft + container.clientWidth) container.scrollLeft = right - container.clientWidth
  }, [state.active, state.tabs])
  useEffect(() => () => {
    for (const timer of closingTimers.current.values()) window.clearTimeout(timer)
    closingTimers.current.clear()
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_HEIGHT_STORAGE_KEY, String(panelHeight))
    } catch {}
  }, [panelHeight])

  useEffect(() => {
    const active = state.active
    if (active === null) return
    setRecentFiles(previous => {
      const next = [active, ...previous.filter(path => path !== active)].slice(0, 12)
      try {
        window.localStorage.setItem(recentStorageKey(sessionId), JSON.stringify(next))
      } catch {}
      return next
    })
  }, [sessionId, state.active])

  useEffect(() => {
    if (!uiHydrated) return
    try {
      window.localStorage.setItem(ideUiStorageKey(sessionId), JSON.stringify({
        tabs: state.tabs,
        active: state.active,
        expanded: state.expanded,
      }))
    } catch {}
  }, [sessionId, state.active, state.expanded, state.tabs, uiHydrated])

  useEffect(() => {
    if (terminalHydrated) rememberTerminalTabs(sessionId, terminalTabs)
  }, [sessionId, terminalHydrated, terminalTabs])

  useEffect(() => {
    const onResize = (): void => {
      setViewportHeight(window.innerHeight)
      setPanelHeight(current => clampPanelHeight(current, window.innerHeight))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => () => { panelResizeCleanup.current?.() }, [])

  const update = useCallback((work: (previous: UiState) => UiState): void => {
    setState(previous => {
      const next = work(previous)
      CACHE.set(sessionId, next)
      return next
    })
  }, [sessionId])

  const appendConsole = useCallback((level: IdeConsoleEntry['level'], message: string): void => {
    consoleId.current += 1
    const time = new Date().toLocaleTimeString(undefined, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setConsoleEntries(previous => [...previous.slice(-199), { id: consoleId.current, time, level, message }])
  }, [])

  const pushNotice = useCallback((key: string, message: string, tone: NoticeTone = 'info'): void => {
    if (notificationSettingsRef.current.mutedKeys.includes(key)) return
    noticeId.current += 1
    setNotice({ id: noticeId.current, key, message, tone })
  }, [])

  const failNotice = useCallback((prefix: string, message?: string): void => {
    const text = message === undefined || message === '' ? prefix : `${prefix}: ${message}`
    pushNotice(`error:${prefix}`, text, 'error')
    appendConsole('error', text)
  }, [appendConsole, pushNotice])

  const dismissNotice = useCallback((): void => { setNotice(null) }, [])

  const rememberFolder = useCallback((path: string): void => {
    setRecentFolders(previous => {
      const next = addRecentFolder(previous, path)
      if (next.length === previous.length && next.every((item, index) => item === previous[index])) return previous
      try {
        window.localStorage.setItem(RECENT_FOLDERS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTIFICATION_SETTINGS_STORAGE_KEY, JSON.stringify(notificationSettings))
    } catch {}
  }, [notificationSettings])

  useEffect(() => {
    const root = state.target?.root
    if (root !== undefined) rememberFolder(root)
  }, [rememberFolder, state.target?.root])

  const runConfirmAction = useCallback(async (action: DialogAction): Promise<void> => {
    if (confirmBusy) return
    setConfirmBusy(true)
    try {
      const result = await action.run()
      if (result !== false) setConfirmDialog(null)
    } catch (error) {
      appendConsole('error', error instanceof Error ? error.message : String(error))
    } finally {
      setConfirmBusy(false)
    }
  }, [appendConsole, confirmBusy])

  const openPanel = useCallback((tab: IdePanelTab): void => {
    if (tab === 'terminal' && terminalTabs.length === 0) {
      const restored = terminalHydrated ? [] : storedTerminalTabs(sessionId)
      const metas = restored.length > 0 ? restored : [freshTerminalTab(sessionId)]
      const next = metas.map((meta, index) => ({
        ...meta,
        label: `${t('terminal')} ${index + 1}`,
        view: terminals.view(sessionId, meta.key, meta.contentId),
      }))
      terminalOrdinal.current = Math.max(terminalOrdinal.current, next.length)
      setTerminalTabs(next)
      setActiveTerminalId(next[0]?.id ?? null)
      setTerminalHydrated(true)
    }
    setPanelTab(tab)
    setPanelOpen(true)
  }, [sessionId, t, terminalHydrated, terminalTabs.length, terminals])

  const toggleTerminal = useCallback((): void => {
    if (panelOpen && panelTab === 'terminal' && activeTerminalId !== null) setPanelOpen(false)
    else openPanel('terminal')
  }, [activeTerminalId, openPanel, panelOpen, panelTab])

  const commitPanelHeight = useCallback((height: number): void => {
    setPanelHeight(clampPanelHeight(height, window.innerHeight))
  }, [])

  const startPanelResize = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    panelResizeCleanup.current?.()
    const handle = event.currentTarget
    const pointerId = event.pointerId
    const dock = panelDock.current
    const startY = event.clientY
    const startHeight = clampPanelHeight(panelHeight, window.innerHeight)
    let latest = startHeight
    let frame: number | undefined
    let detached = false
    const applyFrame = (): void => {
      frame = undefined
      dock?.style.setProperty('--gps-ide-panel-height', `${latest}px`)
    }
    const detach = (): void => {
      if (detached) return
      detached = true
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
        frame = undefined
      }
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('blur', finish)
      try {
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
      } catch {}
      handle.classList.remove('is-dragging')
      document.body.classList.remove('gps-ide-panelResizing')
      panelResizeCleanup.current = null
    }
    const move = (moveEvent: PointerEvent): void => {
      latest = clampPanelHeight(startHeight + startY - moveEvent.clientY, window.innerHeight)
      if (frame === undefined) frame = window.requestAnimationFrame(applyFrame)
    }
    const finish = (): void => {
      if (detached) return
      detach()
      if (dock !== null) {
        dock.style.removeProperty('transition')
        dock.style.setProperty('--gps-ide-panel-height', `${latest}px`)
      }
      setPanelHeight(latest)
    }
    document.body.classList.add('gps-ide-panelResizing')
    handle.classList.add('is-dragging')
    try { handle.setPointerCapture(pointerId) } catch {}
    if (dock !== null) {
      dock.style.transition = 'none'
      dock.style.setProperty('--gps-ide-panel-height', `${startHeight}px`)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
    panelResizeCleanup.current = detach
  }, [panelHeight])

  const resizePanelByKey = useCallback((event: ReactKeyboardEvent<HTMLDivElement>): void => {
    let next: number
    if (event.key === 'ArrowUp') next = panelHeight + 16
    else if (event.key === 'ArrowDown') next = panelHeight - 16
    else if (event.key === 'Home') next = PANEL_MIN_HEIGHT
    else if (event.key === 'End') next = panelMaxHeight(window.innerHeight)
    else return
    event.preventDefault()
    commitPanelHeight(next)
  }, [commitPanelHeight, panelHeight])

  const resetPanelHeight = useCallback((): void => {
    commitPanelHeight(defaultPanelHeight(window.innerHeight))
  }, [commitPanelHeight])

  const newTerminal = useCallback((): void => {
    const meta = freshTerminalTab(sessionId)
    terminalOrdinal.current += 1
    const next: TerminalTab = {
      ...meta,
      label: `${t('terminal')} ${terminalOrdinal.current}`,
      view: terminals.view(sessionId, meta.key, meta.contentId),
    }
    setTerminalTabs(previous => [...previous, next])
    setActiveTerminalId(next.id)
    setTerminalHydrated(true)
    setPanelTab('terminal')
    setPanelOpen(true)
  }, [sessionId, t, terminals])

  const activateTerminal = useCallback((id: string): void => {
    setActiveTerminalId(id)
    setPanelTab('terminal')
    setPanelOpen(true)
  }, [])

  const closeTerminal = useCallback((id: string): void => {
    const index = terminalTabs.findIndex(tab => tab.id === id)
    if (index < 0) return
    const closing = terminalTabs[index]!
    terminals.close(sessionId, closing.key, closing.contentId, closing.view.id)
    const next = terminalTabs.filter(tab => tab.id !== id)
    setTerminalTabs(next)
    setActiveTerminalId(current => {
      if (current !== id) return current
      return next[Math.min(index, next.length - 1)]?.id ?? null
    })
  }, [sessionId, terminalTabs, terminals])

  const refreshPorts = useCallback(async (): Promise<void> => {
    const token = ++portsToken.current
    setPorts(previous => ({ ...previous, status: 'loading', message: undefined }))
    const result = await api.ports(sessionId, new AbortController().signal)
    if (token !== portsToken.current) return
    if (!result.ok) {
      setPorts(previous => ({ ...previous, status: 'error', message: result.error.message }))
      appendConsole('error', `Ports: ${result.error.message}`)
      return
    }
    setPorts({ status: 'ready', items: result.value, updatedAt: Date.now() })
  }, [api, appendConsole, sessionId])

  useEffect(() => {
    if (!panelOpen || panelTab !== 'ports' || !visible) return
    void refreshPorts()
    const timer = window.setInterval(() => { void refreshPorts() }, 3000)
    return () => window.clearInterval(timer)
  }, [panelOpen, panelTab, refreshPorts, visible])

  useEffect(() => {
    const onError = (event: ErrorEvent): void => { appendConsole('error', event.message) }
    const onUnhandled = (event: PromiseRejectionEvent): void => {
      appendConsole('error', event.reason instanceof Error ? event.reason.message : String(event.reason))
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onUnhandled)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onUnhandled)
    }
  }, [appendConsole])

  useEffect(() => {
    if (terminalTabs.length === 0) return
    const sidebarTerminals = (): readonly { sessionId: string; tabId: string; contentId: string; kind: string }[] =>
      sidebarRight.openTabs.getSnapshot().filter(tab => tab.kind === 'terminal')
    const syncHolds = (): void => {
      terminals.retainTabs([
        ...sidebarTerminals(),
        ...terminalTabs.map(tab => ({
          sessionId,
          tabId: tab.key,
          contentId: tab.contentId,
          kind: 'terminal',
        })),
      ])
    }
    syncHolds()
    const unsubscribe = sidebarRight.openTabs.subscribe(syncHolds)
    return () => {
      unsubscribe()
      terminals.retainTabs(sidebarTerminals())
    }
  }, [sessionId, sidebarRight, terminalTabs, terminals])

  useEffect(() => {
    if (!visible) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      if (event.key.toLowerCase() !== 'j') return
      if (quick !== null || confirmDialog !== null || typecheckDialogOpen) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) toggleTerminal()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [confirmDialog, quick, toggleTerminal, typecheckDialogOpen, visible])

  const hasDirtyBuffers = Object.values(state.files)
    .some(buffer => buffer.kind === 'text' && buffer.content !== buffer.saved)
  useEffect(() => {
    if (!hasDirtyBuffers) return
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [hasDirtyBuffers])

  const loadDir = useCallback(async (path: string, quiet = false): Promise<void> => {
    if (!quiet) {
      update(previous => ({
        ...previous,
        dirLoading: { ...previous.dirLoading, [path]: true },
        dirErrors: { ...previous.dirErrors, [path]: '' },
      }))
    }
    const result = await api.list(sessionId, path, new AbortController().signal)
    update(previous => ({
      ...previous,
      ...(quiet ? {} : { dirLoading: { ...previous.dirLoading, [path]: false } }),
      ...(result.ok
        ? { dirEntries: { ...previous.dirEntries, [path]: result.value }, dirErrors: { ...previous.dirErrors, [path]: '' } }
        : { dirErrors: { ...previous.dirErrors, [path]: result.error.message } }),
    }))
  }, [api, sessionId, update])

  const refreshDirs = useCallback(async (extra: readonly string[] = []): Promise<void> => {
    const current = stateRef.current
    const paths = new Set(['', ...current.expanded, ...extra])
    await Promise.all([...paths].map(path => loadDir(path)))
  }, [loadDir])

  useEffect(() => {
    let cancelled = false
    update(previous => ({ ...previous, targetLoading: true, targetError: null }))
    void (async () => {
      const result = await api.target(sessionId)
      if (cancelled) return
      if (!result.ok) {
        update(previous => ({ ...previous, target: null, targetLoading: false, targetError: result.error.message }))
        appendConsole('error', `Workspace failed: ${result.error.message}`)
        return
      }
      update(previous => ({ ...previous, target: result.value, targetLoading: false, targetError: null }))
      appendConsole('info', `Workspace ready: ${result.value.root}`)
      void loadDir('')
    })()
    return () => { cancelled = true }
  }, [api, appendConsole, loadDir, sessionId, targetAttempt, update])

  const setFile = useCallback((path: string, next: BufferState): void => {
    update(previous => ({
      ...previous,
      files: { ...previous.files, [path]: next },
    }))
  }, [update])

  const loadFile = useCallback(async (path: string, force = false): Promise<void> => {
    setSelectedDirectory(parentDirectory(path))
    const existing = stateRef.current.files[path]
    update(previous => ({
      ...previous,
      tabs: previous.tabs.includes(path) ? previous.tabs : [...previous.tabs, path],
      active: path,
      files: existing !== undefined && !force
        ? previous.files
        : { ...previous.files, [path]: loadingBuffer() },
    }))
    if (!force && existing !== undefined && existing.kind !== 'error') return
    const result = await api.read(sessionId, path, new AbortController().signal)
    if (!result.ok) {
      setFile(path, { kind: 'error', message: result.error.message })
      appendConsole('error', `Read failed: ${path}: ${result.error.message}`)
      return
    }
    if (result.value.kind === 'text') {
      const content = normalizeLf(result.value.content)
      setFile(path, {
        kind: 'text',
        content,
        saved: content,
        version: result.value.version,
        eol: result.value.eol,
        size: result.value.size,
        changedLines: [],
        viewMode: defaultPreviewMode(path),
      })
      appendConsole('info', `Opened ${path}`)
      return
    }
    setFile(path, {
      kind: result.value.kind,
      ...(result.value.size === undefined ? {} : { size: result.value.size }),
    })
  }, [api, appendConsole, sessionId, setFile, update])

  useEffect(() => {
    if (restoreAttempted.current || state.target === null) return
    restoreAttempted.current = true
    let cancelled = false
    let restore: ReturnType<typeof parseIdeUiRestore> = null
    try {
      restore = parseIdeUiRestore(window.localStorage.getItem(ideUiStorageKey(sessionId)))
    } catch {}
    if (restore === null || restore.tabs.length === 0) {
      setUiHydrated(true)
      return
    }
    void (async () => {
      const listing = await api.filesOf(sessionId, new AbortController().signal)
      if (cancelled) return
      if (!listing.ok) {
        setUiHydrated(true)
        return
      }
      const available = new Set(listing.value.paths)
      const tabs = restore.tabs.filter(path => available.has(path))
      if (tabs.length === 0) {
        setUiHydrated(true)
        return
      }
      const active = restore.active !== null && tabs.includes(restore.active) ? restore.active : tabs[0]!
      update(previous => ({ ...previous, tabs, active, expanded: restore.expanded }))
      await Promise.all(tabs.map(path => loadFile(path)))
      if (cancelled) return
      update(previous => ({ ...previous, active }))
      setUiHydrated(true)
    })()
    return () => {
      cancelled = true
      restoreAttempted.current = false
    }
  }, [api, loadFile, sessionId, state.target, update])

  const updateContent = useCallback((path: string, content: string): void => {
    update(previous => {
      const currentFile = previous.files[path]
      if (currentFile === undefined || currentFile.kind !== 'text') return previous
      return {
        ...previous,
        files: { ...previous.files, [path]: { ...currentFile, content, changedLines: [] } },
      }
    })
  }, [update])

  const setPreviewMode = useCallback((path: string, mode: 'source' | 'preview'): void => {
    update(previous => {
      const currentFile = previous.files[path]
      if (currentFile === undefined || currentFile.kind !== 'text') return previous
      return { ...previous, files: { ...previous.files, [path]: { ...currentFile, viewMode: mode } } }
    })
  }, [update])

  const saveFile = useCallback(async (path: string, force = false): Promise<boolean> => {
    const current = stateRef.current.files[path]
    if (current === undefined || current.kind !== 'text' || current.saving === true) return false
    if (!force && current.content === current.saved && current.conflict !== true) return false
    const sentContent = current.content
    update(previous => {
      const buffer = previous.files[path]
      if (buffer === undefined || buffer.kind !== 'text') return previous
      return { ...previous, files: { ...previous.files, [path]: { ...buffer, saving: true, saveError: null } } }
    })
    const result = await api.write(sessionId, {
      path,
      content: sentContent,
      version: current.version,
      eol: current.eol,
      force,
    }, new AbortController().signal)
    if (!result.ok) {
      update(previous => {
        const buffer = previous.files[path]
        if (buffer === undefined || buffer.kind !== 'text') return previous
        return {
          ...previous,
          files: {
            ...previous.files,
            [path]: {
              ...buffer,
              saving: false,
              saveError: result.error.message,
              ...(result.error.code === 'STALE_VERSION' ? { conflict: true } : {}),
            },
          },
        }
      })
      appendConsole('error', `Save failed: ${path}: ${result.error.message}`)
      return false
    }
    update(previous => {
      const buffer = previous.files[path]
      if (buffer === undefined || buffer.kind !== 'text') return previous
      return {
        ...previous,
        files: {
          ...previous.files,
          [path]: {
            ...buffer,
            saving: false,
            saveError: null,
            conflict: false,
            saved: sentContent,
            version: result.value.version,
            size: result.value.size,
            changedLines: [],
          },
        },
      }
    })
    appendConsole('info', `Saved ${path}`)
    if (/\.(?:tsx?|jsx?|json)$/i.test(path)) setCheckSignal(value => value + 1)
    if (/(^|\/)(?:package\.json|.*lock(?:\.json|\.yaml)?|pnpm-lock\.yaml|yarn\.lock|tsconfig.*\.json|pyproject\.toml|requirements\.txt|Cargo\.toml|go\.mod)$/i.test(path)) {
      setEnvironmentSignal(value => value + 1)
    }
    return true
  }, [api, appendConsole, sessionId, update])

  const runEditorCommand = useCallback(async (command: IdeEditorCommand): Promise<void> => {
    const current = stateRef.current
    const path = current.active
    if (path === null) return
    const buffer = current.files[path]
    if (buffer === undefined || buffer.kind !== 'text') return
    try {
      await command.run({
        path,
        extension: fileLanguageKey(path),
        content: buffer.content,
        root: current.target?.root ?? null,
        setContent(next) {
          if (stateRef.current.active === path) updateContent(path, next)
        },
        notify(message, kind = 'info') {
          if (kind === 'error') failNotice(message)
          else {
            pushNotice(`extension:${message}`, message)
            appendConsole('info', message)
          }
        },
      })
    } catch (error) {
      failNotice(`${command.label} failed`, error instanceof Error ? error.message : undefined)
    }
  }, [appendConsole, failNotice, pushNotice, updateContent])

  const handleCheckResult = useCallback((result: IdeTypecheckResult): void => {
    setProblems(result)
  }, [])

  const fileChecks = useRef(new Map<string, number>())
  const checkFileFromDisk = useCallback(async (path: string): Promise<void> => {
    const generation = (fileChecks.current.get(path) ?? 0) + 1
    fileChecks.current.set(path, generation)
    const result = await api.read(sessionId, path, new AbortController().signal)
    if (fileChecks.current.get(path) !== generation || !result.ok) return
    const incoming = result.value
    update(previous => {
      const buffer = previous.files[path]
      if (buffer === undefined || buffer.kind === 'loading') return previous

      if (incoming.kind === 'text') {
        const content = normalizeLf(incoming.content)
        if (buffer.kind !== 'text') {
          return {
            ...previous,
            files: {
              ...previous.files,
              [path]: {
                kind: 'text', content, saved: content, version: incoming.version, eol: incoming.eol,
                size: incoming.size, changedLines: [], viewMode: defaultPreviewMode(path),
              },
            },
          }
        }
        if (buffer.version === incoming.version && buffer.content === content) return previous
        if (buffer.content === content) {
          return {
            ...previous,
            files: {
              ...previous.files,
              [path]: {
                ...buffer, saved: content, version: incoming.version, eol: incoming.eol, size: incoming.size,
                conflict: false, saveError: null, changedLines: [],
              },
            },
          }
        }
        if (buffer.content !== buffer.saved || buffer.conflict === true) {
          if (buffer.conflict === true) return previous
          return { ...previous, files: { ...previous.files, [path]: { ...buffer, conflict: true } } }
        }
        return {
          ...previous,
          files: {
            ...previous.files,
            [path]: {
              ...buffer, content, saved: content, version: incoming.version, eol: incoming.eol, size: incoming.size,
              conflict: false, saveError: null, changedLines: changedLineNumbers(buffer.content, content),
            },
          },
        }
      }

      if (buffer.kind === 'text') {
        if (buffer.content !== buffer.saved || buffer.conflict === true) {
          if (buffer.conflict === true) return previous
          return { ...previous, files: { ...previous.files, [path]: { ...buffer, conflict: true } } }
        }
        const status: StatusBuffer = incoming.kind === 'binary'
          ? { kind: 'binary', ...(incoming.size === undefined ? {} : { size: incoming.size }) }
          : { kind: 'too-large', ...(incoming.size === undefined ? {} : { size: incoming.size }) }
        return { ...previous, files: { ...previous.files, [path]: status } }
      }
      return previous
    })
  }, [api, sessionId, update])

  const dirSyncTimers = useRef(new Map<string, number>())
  const fileSyncTimers = useRef(new Map<string, number>())
  const scheduleDirSync = useCallback((watchedPath: string): void => {
    const path = watchedPath === '.' ? '' : watchedPath
    if (path !== '' && !stateRef.current.expanded.includes(path)) return
    if (dirSyncTimers.current.has(path)) return
    const timer = window.setTimeout(() => {
      dirSyncTimers.current.delete(path)
      void loadDir(path, true)
    }, 80)
    dirSyncTimers.current.set(path, timer)
  }, [loadDir])

  const scheduleFileSync = useCallback((path: string): void => {
    if (!stateRef.current.tabs.includes(path)) return
    if (fileSyncTimers.current.has(path)) return
    const timer = window.setTimeout(() => {
      fileSyncTimers.current.delete(path)
      void checkFileFromDisk(path)
    }, 80)
    fileSyncTimers.current.set(path, timer)
  }, [checkFileFromDisk])

  const directoryWatch = useRef<WorkspaceWatchSet | null>(null)
  const fileWatch = useRef<WorkspaceWatchSet | null>(null)
  useEffect(() => {
    const directories = new WorkspaceWatchSet(watchRemote, sessionId, path => { scheduleDirSync(path) })
    const files = new WorkspaceWatchSet(watchRemote, sessionId, path => { scheduleFileSync(path) })
    directoryWatch.current = directories
    fileWatch.current = files
    return () => {
      directories.dispose()
      files.dispose()
      if (directoryWatch.current === directories) directoryWatch.current = null
      if (fileWatch.current === files) fileWatch.current = null
    }
  }, [scheduleDirSync, scheduleFileSync, sessionId, watchRemote])

  useEffect(() => {
    if (!visible || state.target === null || state.targetError !== null) {
      directoryWatch.current?.sync([])
      fileWatch.current?.sync([])
      return
    }
    directoryWatch.current?.sync(['.', ...state.expanded.filter(path => path !== '')])
    fileWatch.current?.sync(state.tabs)
  }, [state.expanded, state.target, state.targetError, state.tabs, visible])

  useEffect(() => {
    if (visible) return
    for (const timer of dirSyncTimers.current.values()) window.clearTimeout(timer)
    for (const timer of fileSyncTimers.current.values()) window.clearTimeout(timer)
    dirSyncTimers.current.clear()
    fileSyncTimers.current.clear()
  }, [visible])

  useEffect(() => () => {
    for (const timer of dirSyncTimers.current.values()) window.clearTimeout(timer)
    for (const timer of fileSyncTimers.current.values()) window.clearTimeout(timer)
    dirSyncTimers.current.clear()
    fileSyncTimers.current.clear()
  }, [])

  const copyActive = useCallback(async (path: string): Promise<void> => {
    const buffer = stateRef.current.files[path]
    if (buffer === undefined || buffer.kind !== 'text') return
    try {
      await navigator.clipboard.writeText(buffer.content)
      pushNotice('copied', t('copied'))
    } catch (error) {
      failNotice(t('copyFailed'), error instanceof Error ? error.message : undefined)
    }
  }, [failNotice, pushNotice, t])

  const performCloseTabs = useCallback((paths: readonly string[]): void => {
    if (paths.length === 0) return
    const closing = new Set(paths)
    update(previous => {
      const tabs = previous.tabs.filter(tab => !closing.has(tab))
      const active = nextActiveTab(previous.tabs, previous.active, closing)
      const files = { ...previous.files }
      for (const path of closing) delete files[path]
      return { ...previous, tabs, active, files }
    })
    const active = stateRef.current.active
    if (active !== null && closing.has(active)) setCursor(null)
    setReveal(previous => previous !== null && closing.has(previous.path) ? null : previous)
  }, [update])

  const performCloseTab = useCallback((path: string): void => {
    performCloseTabs([path])
  }, [performCloseTabs])

  const closeTab = useCallback((path: string): void => {
    const buffer = stateRef.current.files[path]
    if (buffer !== undefined && buffer.kind === 'text' && buffer.content !== buffer.saved) {
      setConfirmDialog({
        title: t('unsavedChanges'),
        message: t('unsavedClose'),
        actions: [
          {
            label: t('dontSave'),
            tone: 'danger',
            run: () => performCloseTab(path),
          },
          {
            label: t('save'),
            tone: 'primary',
            run: async () => {
              const saved = await saveFile(path)
              if (!saved) return false
              performCloseTab(path)
              return true
            },
          },
        ],
      })
      return
    }
    performCloseTab(path)
  }, [performCloseTab, saveFile, t])

  const closeTabs = useCallback((paths: readonly string[]): void => {
    const current = stateRef.current
    const targets = paths.filter(path => current.tabs.includes(path))
    if (targets.length === 0) return
    const dirty = targets.filter(path => {
      const buffer = current.files[path]
      return buffer !== undefined && buffer.kind === 'text' && buffer.content !== buffer.saved
    })
    if (dirty.length === 0) {
      performCloseTabs(targets)
      return
    }
    setConfirmDialog({
      title: t('unsavedChanges'),
      message: t('unsavedClose'),
      actions: [
        {
          label: t('dontSave'),
          tone: 'danger',
          run: () => { performCloseTabs(targets) },
        },
        {
          label: t('saveAll'),
          tone: 'primary',
          run: async () => {
            for (const path of dirty) {
              const saved = await saveFile(path)
              if (!saved) return false
            }
            performCloseTabs(targets)
            return true
          },
        },
      ],
    })
  }, [performCloseTabs, saveFile, t])

  const activateTab = useCallback((path: string): void => {
    setReveal(null)
    update(previous => ({ ...previous, active: path }))
    setSelectedDirectory(parentDirectory(path))
    setCursor(null)
  }, [update])

  const handleTabKey = useCallback((event: ReactKeyboardEvent<HTMLButtonElement>, path: string): void => {
    const tabs = stateRef.current.tabs
    const index = tabs.indexOf(path)
    if (index < 0) return
    if (event.key === 'Delete') {
      event.preventDefault()
      closeTab(path)
      return
    }
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else return
    event.preventDefault()
    const next = tabs[nextIndex]
    if (next === undefined) return
    activateTab(next)
    window.requestAnimationFrame(() => {
      tabsRef.current?.querySelectorAll<HTMLButtonElement>('.gps-ide-tabButton')[nextIndex]?.focus()
    })
  }, [activateTab, closeTab])

  const toggleDir = useCallback((path: string): void => {
    setSelectedDirectory(path)
    const current = stateRef.current
    if (closingTimers.current.has(path)) {
      const timer = closingTimers.current.get(path)
      if (timer !== undefined) window.clearTimeout(timer)
      closingTimers.current.delete(path)
      setClosingDirs(previous => previous.filter(item => item !== path))
      return
    }
    if (current.expanded.includes(path)) {
      setClosingDirs(previous => previous.includes(path) ? previous : [...previous, path])
      const timer = window.setTimeout(() => {
        closingTimers.current.delete(path)
        setClosingDirs(previous => previous.filter(item => item !== path))
        update(previous => ({ ...previous, expanded: previous.expanded.filter(item => item !== path) }))
      }, TREE_CLOSE_MS)
      closingTimers.current.set(path, timer)
      return
    }
    update(previous => ({ ...previous, expanded: [...previous.expanded, path] }))
    if (current.dirEntries[path] === undefined) void loadDir(path)
  }, [loadDir, update])

  const refreshAll = useCallback(async (): Promise<void> => {
    await refreshDirs([''])
  }, [refreshDirs])

  const createNewFile = useCallback(async (input: string): Promise<boolean> => {
    const path = cleanEditorPath(input)
    if (path === '') return false
    const result = await api.write(sessionId, {
      path,
      content: '',
      version: null,
      eol: 'lf',
    }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t('newFileFailed'), result.error.message)
      return false
    }
    appendConsole('info', `Created file: ${path}`)
    quickCache.current = null
    setSelectedDirectory(parentDirectory(path))
    update(previous => ({
      ...previous,
      expanded: [...new Set([...previous.expanded, ...relativeDirs(path)])],
      tabs: previous.tabs.includes(path) ? previous.tabs : [...previous.tabs, path],
      active: path,
      files: {
        ...previous.files,
        [path]: { kind: 'text', content: '', saved: '', version: result.value.version, eol: 'none', size: 0, changedLines: [], viewMode: 'source' },
      },
    }))
    await refreshDirs(['', ...relativeDirs(path)])
    setNotice(null)
    return true
  }, [api, appendConsole, failNotice, refreshDirs, sessionId, t, update])

  const createNewDirectory = useCallback(async (input: string): Promise<boolean> => {
    const path = cleanEditorPath(input)
    if (path === '') return false
    const result = await api.createDirectory(sessionId, { path }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t('newFolderFailed'), result.error.message)
      return false
    }
    appendConsole('info', `Created folder: ${path}`)
    quickCache.current = null
    setSelectedDirectory(path)
    update(previous => ({
      ...previous,
      expanded: [...new Set([...previous.expanded, ...relativeDirs(path)])],
    }))
    await refreshDirs(['', ...relativeDirs(path), path])
    setNotice(null)
    return true
  }, [api, appendConsole, failNotice, refreshDirs, sessionId, t, update])

  const startCreate = useCallback((kind: TreeDraft['kind'], directory?: string): void => {
    const targetDirectory = directory ?? selectedDirectoryRef.current
    setSelectedDirectory(targetDirectory)
    update(previous => ({
      ...previous,
      expanded: [...new Set([...previous.expanded, ...relativeDirs(targetDirectory), targetDirectory])],
    }))
    setDraft({ directory: targetDirectory, kind, value: '' })
    void loadDir(targetDirectory)
  }, [loadDir, update])

  const newFile = useCallback((directory?: string): void => {
    startCreate('file', directory)
  }, [startCreate])

  const newFolder = useCallback((directory?: string): void => {
    startCreate('directory', directory)
  }, [startCreate])

  const performRelocation = useCallback(async (path: string, next: string, kind: IdeEntry['kind'], mode: 'rename' | 'move'): Promise<boolean> => {
    const verb = mode === 'move' ? 'Moved' : 'Renamed'
    const failureKey = mode === 'move' ? 'moveFailed' : 'renameFailed'
    if (kind === 'directory') {
      const result = await api.renameDirectory(sessionId, { from: path, to: next }, new AbortController().signal)
      if (!result.ok) {
        failNotice(t(failureKey), result.error.message)
        return false
      }
      appendConsole('info', `${verb} folder: ${path} → ${next}`)
      quickCache.current = null
      const remappedExpanded = stateRef.current.expanded
        .map(current => replacePathPrefix(current, path, next))
        .filter(current => isPathInside(current, next))
      update(previous => {
        const files: Record<string, BufferState> = {}
        for (const [currentPath, buffer] of Object.entries(previous.files)) {
          files[replacePathPrefix(currentPath, path, next)] = buffer
        }
        const dirEntries: Record<string, readonly IdeEntry[]> = {}
        for (const [directory, entries] of Object.entries(previous.dirEntries)) {
          dirEntries[replacePathPrefix(directory, path, next)] = entries.map(entry => ({
            ...entry,
            path: replacePathPrefix(entry.path, path, next),
          }))
        }
        return {
          ...previous,
          files,
          dirEntries,
          tabs: previous.tabs.map(tab => replacePathPrefix(tab, path, next)),
          active: previous.active === null ? null : replacePathPrefix(previous.active, path, next),
          expanded: [...new Set([...previous.expanded.map(item => replacePathPrefix(item, path, next)), ...relativeDirs(next)])],
        }
      })
      setSelectedDirectory(current => isPathInside(current, path) ? replacePathPrefix(current, path, next) : current)
      await refreshDirs(['', ...relativeDirs(path), ...relativeDirs(next), ...remappedExpanded])
      return true
    }
    const buffer = stateRef.current.files[path]
    let version = buffer?.kind === 'text' ? buffer.version : undefined
    if (version === undefined) {
      const latest = await api.read(sessionId, path, new AbortController().signal)
      if (latest.ok && latest.value.kind === 'text') version = latest.value.version
    }
    const result = await api.rename(sessionId, { from: path, to: next, version: version ?? '' }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t(failureKey), result.error.message)
      return false
    }
    appendConsole('info', `${verb} file: ${path} → ${next}`)
    quickCache.current = null
    update(previous => {
      const files = { ...previous.files }
      const currentFile = files[path]
      delete files[path]
      if (currentFile !== undefined) {
        files[next] = currentFile.kind === 'text'
          ? { ...currentFile, version: result.value.version, size: result.value.size }
          : currentFile
      }
      return {
        ...previous,
        files,
        tabs: previous.tabs.map(tab => tab === path ? next : tab),
        active: previous.active === path ? next : previous.active,
        expanded: [...new Set([...previous.expanded, ...relativeDirs(next)])],
      }
    })
    setSelectedDirectory(parentDirectory(next))
    await refreshDirs(['', ...relativeDirs(path), ...relativeDirs(next)])
    return true
  }, [api, appendConsole, failNotice, refreshDirs, sessionId, t, update])

  const performRename = useCallback(async (path: string, input: string, kind: IdeEntry['kind']): Promise<boolean> => {
    const next = cleanEditorPath(input)
    if (next === '') return false
    if (next === path) return true
    return performRelocation(path, next, kind, 'rename')
  }, [performRelocation])

  const moveEntry = useCallback((entry: IdeEntry, targetDirectory: string): void => {
    const current = stateRef.current
    const block = moveTargetBlock(entry, targetDirectory, current.dirEntries[targetDirectory])
    if (block === 'same-parent') return
    if (block === 'self-or-descendant') {
      failNotice(t('moveFailed'), t('moveIntoSelf'))
      return
    }
    if (block === 'conflict') {
      failNotice(t('moveFailed'), t('moveConflict'))
      return
    }
    if (entry.kind === 'directory' && current.target?.remote === true) {
      failNotice(t('moveFailed'), t('moveRemoteUnsupported'))
      return
    }
    const next = moveDestination(entry, targetDirectory)
    void (async () => {
      const ok = await performRelocation(entry.path, next, entry.kind, 'move')
      if (ok && entry.kind === 'directory') setSelectedDirectory(targetDirectory)
    })()
  }, [failNotice, performRelocation, t])

  const beginOsDrag = useCallback((entry: IdeEntry): Promise<unknown> | void => {
    const target = stateRef.current.target
    if (target === null || target.remote) return
    return window.__gpsIdeDesktopDrag?.startDrag([workspacePath(target.root, entry.path)])
  }, [])

  const importExternal = useCallback((paths: readonly string[], targetDirectory: string): void => {
    if (paths.length === 0) {
      failNotice(t('importFailed'), t('importUnavailable'))
      return
    }
    const target = stateRef.current.target
    if (target === null || target.remote) {
      failNotice(t('importFailed'), t('importRemoteUnsupported'))
      return
    }
    setSelectedDirectory(targetDirectory)
    update(previous => ({
      ...previous,
      expanded: [...new Set([...previous.expanded, ...relativeDirs(targetDirectory), targetDirectory])],
    }))
    void (async () => {
      const result = await api.importExternal(sessionId, { paths, directory: targetDirectory }, new AbortController().signal)
      const refresh = ['', ...relativeDirs(targetDirectory), targetDirectory]
      if (!result.ok) {
        failNotice(t('importFailed'), result.error.message)
        await refreshDirs(refresh)
        return
      }
      const count = result.value.paths.length
      quickCache.current = null
      appendConsole('info', `${t('imported')} ${count} item${count === 1 ? '' : 's'} → ${targetDirectory || '/'}`)
      await refreshDirs(refresh)
      pushNotice('imported', `${t('imported')} ${count} item${count === 1 ? '' : 's'}`)
    })()
  }, [api, appendConsole, failNotice, pushNotice, refreshDirs, sessionId, t, update])

  const renameFile = useCallback((entry: IdeEntry): void => {
    setTreeMenu(null)
    const directory = parentDirectory(entry.path)
    const next: TreeDraft = {
      directory,
      kind: entry.kind === 'directory' ? 'directory' : 'file',
      value: basename(entry.path),
      mode: 'rename',
      originalPath: entry.path,
      originalKind: entry.kind,
    }
    draftRef.current = next
    setDraft(next)
    setSelectedDirectory(directory)
  }, [])

  const removeFile = useCallback(async (path: string): Promise<void> => {
    const result = await api.remove(sessionId, { path, version: '' }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t('deleteFailed'), result.error.message)
      return
    }
    appendConsole('info', `Deleted file: ${path}`)
    quickCache.current = null
    update(previous => {
      const files = { ...previous.files }
      delete files[path]
      const tabs = previous.tabs.filter(tab => tab !== path)
      let active = previous.active
      if (previous.active === path) {
        const index = previous.tabs.indexOf(path)
        active = tabs[Math.min(index, tabs.length - 1)] ?? null
      }
      const dirEntries: Record<string, readonly IdeEntry[]> = {}
      for (const [directory, entries] of Object.entries(previous.dirEntries)) {
        dirEntries[directory] = entries.filter(entry => entry.path !== path)
      }
      return {
        ...previous,
        files,
        tabs,
        active,
        dirEntries,
      }
    })
    await refreshDirs(['', ...relativeDirs(path)])
  }, [api, appendConsole, failNotice, refreshDirs, sessionId, t, update])

  const removeDirectory = useCallback(async (path: string): Promise<void> => {
    const result = await api.removeDirectory(sessionId, { path }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t('deleteFailed'), result.error.message)
      return
    }
    appendConsole('info', `Deleted folder: ${path}`)
    quickCache.current = null
    update(previous => {
      const files = { ...previous.files }
      for (const currentPath of Object.keys(files)) {
        if (isPathInside(currentPath, path)) delete files[currentPath]
      }
      const tabs = previous.tabs.filter(tab => !isPathInside(tab, path))
      let active = previous.active
      if (previous.active !== null && isPathInside(previous.active, path)) {
        const index = previous.tabs.indexOf(previous.active)
        active = tabs[Math.min(index, tabs.length - 1)] ?? null
      }
      const dirEntries: Record<string, readonly IdeEntry[]> = {}
      for (const [directory, entries] of Object.entries(previous.dirEntries)) {
        if (isPathInside(directory, path)) continue
        dirEntries[directory] = entries.filter(entry => !isPathInside(entry.path, path))
      }
      return {
        ...previous,
        files,
        tabs,
        active,
        dirEntries,
        expanded: previous.expanded.filter(item => item === '' || !isPathInside(item, path)),
      }
    })
    setSelectedDirectory(current => isPathInside(current, path) ? parentDirectory(path) : current)
    await refreshDirs(['', ...relativeDirs(path)])
  }, [api, appendConsole, failNotice, refreshDirs, sessionId, t, update])

  const deleteEntry = useCallback((entry: IdeEntry): void => {
    setDraft(null)
    setConfirmDialog({
      message: `${entry.kind === 'directory' ? t('deleteFolderConfirm') : t('deleteConfirm')} ${entry.path}`,
      actions: [{
        label: t('confirm'),
        tone: 'danger',
        run: () => {
          if (entry.kind === 'directory') void removeDirectory(entry.path)
          else void removeFile(entry.path)
        },
      }],
    })
  }, [removeDirectory, removeFile, t])

  const duplicateFile = useCallback(async (entry: IdeEntry): Promise<void> => {
    if (entry.kind !== 'file') return
    const directory = parentDirectory(entry.path)
    let entries = stateRef.current.dirEntries[directory]
    if (entries === undefined) {
      const listed = await api.list(sessionId, directory, new AbortController().signal)
      if (!listed.ok) {
        failNotice(t('duplicateFailed'), listed.error.message)
        return
      }
      entries = listed.value
    }
    const name = basename(entry.path)
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : name
    const extension = dot > 0 ? name.slice(dot) : ''
    const names = new Set(entries.map(item => item.name))
    let counter = 1
    let candidate = ''
    do {
      candidate = `${stem} copy${counter === 1 ? '' : ` ${counter}`}${extension}`
      counter += 1
    } while (names.has(candidate))
    const next = directory === '' ? candidate : `${directory}/${candidate}`
    const source = await api.read(sessionId, entry.path, new AbortController().signal)
    if (!source.ok) {
      failNotice(t('duplicateFailed'), source.error.message)
      return
    }
    if (source.value.kind !== 'text') {
      failNotice(t('duplicateFailed'), t('duplicateTextOnly'))
      return
    }
    const result = await api.write(sessionId, {
      path: next,
      content: source.value.content,
      version: null,
      eol: source.value.eol,
    }, new AbortController().signal)
    if (!result.ok) {
      failNotice(t('duplicateFailed'), result.error.message)
      return
    }
    appendConsole('info', `Duplicated ${entry.path} → ${next}`)
    quickCache.current = null
    update(previous => ({
      ...previous,
      expanded: [...new Set([...previous.expanded, ...relativeDirs(next)])],
    }))
    await refreshDirs(['', ...relativeDirs(next)])
    void loadFile(next)
  }, [api, appendConsole, failNotice, loadFile, refreshDirs, sessionId, t, update])

  const copyText = useCallback(async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      pushNotice('pathCopied', t('pathCopied'))
    } catch (error) {
      failNotice(t('copyFailed'), error instanceof Error ? error.message : undefined)
    }
  }, [failNotice, pushNotice, t])

  const copyPath = useCallback((entry: IdeEntry): void => {
    const root = stateRef.current.target?.root
    if (root === undefined) return
    void copyText(workspacePath(root, entry.path))
  }, [copyText])

  const copyRelativePath = useCallback((entry: IdeEntry): void => {
    void copyText(entry.path)
  }, [copyText])

  const revealEntry = useCallback(async (entry: IdeEntry): Promise<void> => {
    const result = await api.reveal(sessionId, { path: entry.path }, new AbortController().signal)
    if (!result.ok) failNotice(t('revealFailed'), result.error.message)
  }, [api, failNotice, sessionId, t])

  const collapseAll = useCallback((): void => {
    update(previous => previous.expanded.length <= 1 ? previous : { ...previous, expanded: [''] })
  }, [update])

  const openTreeMenu = useCallback((target: IdeEntry | null, point: { readonly x: number; readonly y: number }): void => {
    setSelectedDirectory(target === null ? '' : target.kind === 'directory' ? target.path : parentDirectory(target.path))
    setTreeMenu({ target, x: point.x, y: point.y })
  }, [])

  const closeTreeMenu = useCallback((): void => { setTreeMenu(null) }, [])

  const openTabMenu = useCallback((path: string, x: number, y: number): void => {
    setTabMenu({ path, x, y, tabs: stateRef.current.tabs })
  }, [])

  const closeTabMenu = useCallback((): void => { setTabMenu(null) }, [])

  const handleTabMenuCommand = useCallback((command: TabMenuCommand, path: string): void => {
    const tabs = stateRef.current.tabs
    if (command === 'close') {
      closeTab(path)
      return
    }
    if (command === 'copyPath') {
      const root = stateRef.current.target?.root
      if (root !== undefined) void copyText(workspacePath(root, path))
      return
    }
    if (command === 'copyRelativePath') {
      void copyText(path)
      return
    }
    if (command === 'reveal') {
      void revealEntry({ name: basename(path), path, kind: 'file' })
      return
    }
    if (command === 'closeOthers' || command === 'closeLeft' || command === 'closeRight' || command === 'closeAll') {
      closeTabs(tabCloseTargets(tabs, path, command))
    }
  }, [closeTab, closeTabs, copyText, revealEntry])

  const submitDraft = useCallback(async (): Promise<void> => {
    const current = draftRef.current
    if (current === null || current.busy === true) return
    const name = current.value.trim()
    if (name === '') return
    if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
      pushNotice('nameInvalid', t('nameInvalid'))
      return
    }
    const path = current.directory === '' ? name : `${current.directory}/${name}`
    if (current.mode === 'rename' && current.originalPath !== undefined) {
      if (path === current.originalPath) {
        draftRef.current = null
        setDraft(null)
        return
      }
      const busyDraft = { ...current, busy: true }
      draftRef.current = busyDraft
      setDraft(busyDraft)
      const ok = await performRename(current.originalPath, path, current.originalKind ?? current.kind)
      if (draftRef.current !== busyDraft) return
      if (!ok) {
        draftRef.current = { ...current, busy: false }
        setDraft({ ...current, busy: false })
        return
      }
      draftRef.current = null
      setDraft(null)
      return
    }
    const busyDraft = { ...current, busy: true }
    draftRef.current = busyDraft
    setDraft(busyDraft)
    const ok = current.kind === 'directory' ? await createNewDirectory(path) : await createNewFile(path)
    if (draftRef.current !== busyDraft) return
    if (!ok) {
      draftRef.current = { ...current, busy: false }
      setDraft({ ...current, busy: false })
      return
    }
    draftRef.current = null
    setDraft(null)
  }, [createNewDirectory, createNewFile, performRename, pushNotice, t])

  const changeDraft = useCallback((value: string): void => {
    setDraft(previous => {
      if (previous === null) return previous
      const next = { ...previous, value }
      draftRef.current = next
      return next
    })
  }, [])

  const cancelDraft = useCallback((): void => {
    draftRef.current = null
    setDraft(null)
  }, [])

  const blurDraft = useCallback((): void => {
    const current = draftRef.current
    if (current === null || current.busy === true) return
    if (current.value.trim() === '') cancelDraft()
    else void submitDraft()
  }, [cancelDraft, submitDraft])

  const openQuick = useCallback(async (): Promise<void> => {
    const token = ++quickToken.current
    const cached = quickCache.current
    const warm = cached !== null && cached.sessionId === sessionId && Date.now() - cached.at < 30_000
    setQuick({
      status: warm ? 'ready' : 'loading',
      paths: warm ? cached.paths : [],
      truncated: warm ? cached.truncated : false,
      query: '',
      index: 0,
    })
    const result = await api.filesOf(sessionId, new AbortController().signal)
    if (token !== quickToken.current) return
    if (!result.ok) {
      if (!warm) setQuick({ status: 'error', paths: [], truncated: false, query: '', index: 0, message: result.error.message })
      return
    }
    quickCache.current = { sessionId, paths: result.value.paths, truncated: result.value.truncated, at: Date.now() }
    setQuick(previous => previous === null ? null : {
      ...previous,
      status: 'ready',
      paths: result.value.paths,
      truncated: result.value.truncated,
      index: Math.min(previous.index, Math.max(0, result.value.paths.length - 1)),
    })
  }, [api, sessionId])

  const closeQuick = useCallback((): void => {
    quickToken.current += 1
    setQuick(null)
  }, [])

  const openFileNow = useCallback((path: string): void => {
    closeQuick()
    setReveal(null)
    void loadFile(path)
  }, [closeQuick, loadFile])

  const openFileAt = useCallback(async (path: string, line: number, column: number): Promise<void> => {
    await loadFile(path)
    revealToken.current += 1
    setReveal({ path, line, column, token: revealToken.current })
  }, [loadFile])

  const definitionFiles = useMemo<DefinitionFiles>(() => ({
    listPaths: async () => {
      const cached = quickCache.current
      if (cached !== null && cached.sessionId === sessionId && Date.now() - cached.at < 30_000) return cached.paths
      const result = await api.filesOf(sessionId, new AbortController().signal)
      if (!result.ok) return []
      quickCache.current = { sessionId, paths: result.value.paths, truncated: result.value.truncated, at: Date.now() }
      return result.value.paths
    },
    readText: async path => {
      const buffer = stateRef.current.files[path]
      if (buffer !== undefined) return buffer.kind === 'text' ? buffer.content : null
      const result = await api.read(sessionId, path, new AbortController().signal)
      return result.ok && result.value.kind === 'text' ? normalizeLf(result.value.content) : null
    },
    searchSymbol: async name => {
      const result = await api.search(sessionId, {
        query: name, caseSensitive: true, wholeWord: true, limit: 500,
      }, new AbortController().signal)
      if (!result.ok) return []
      return result.value.matches.map(match => ({
        path: match.path, line: match.line, column: match.column, preview: match.preview,
      }))
    },
  }), [api, sessionId])

  const findDefinition = useCallback(
    (fromPath: string, content: string, position: number) =>
      resolveDefinitionAt({ path: fromPath, text: content, position }, definitionFiles),
    [definitionFiles],
  )

  const goToDefinition = useCallback(async (fromPath: string, content: string, position: number): Promise<void> => {
    const target = await findDefinition(fromPath, content, position)
    if (target === null) {
      pushNotice('definitionNotFound', t('definitionNotFound'))
      return
    }
    await openFileAt(target.path, target.line, target.column)
  }, [findDefinition, openFileAt, pushNotice, t])

  const hoverDefinition = useCallback(async (
    fromPath: string, content: string, position: number,
  ): Promise<DefinitionHoverInfo | null> => {
    const target = await findDefinition(fromPath, content, position)
    if (target === null) return null
    const text = target.path === fromPath ? content : await definitionFiles.readText(target.path)
    return text === null ? null : definitionHoverInfo(text, target)
  }, [definitionFiles, findDefinition])

  const quickResults = useMemo(() => {
    if (quick === null || quick.status !== 'ready') return []
    const query = quick.query.trim()
    if (query === '') return orderQuickFiles(quick.paths, recentFiles)
    return quick.paths
      .map(path => ({ path, score: scoreFile(path, query) }))
      .filter((entry): entry is { path: string; score: number } => entry.score !== null)
      .sort((left, right) => right.score - left.score || left.path.localeCompare(right.path))
      .slice(0, 80)
      .map(entry => entry.path)
  }, [quick, recentFiles])

  const handleQuickKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (quick === null) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeQuick()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (quickResults.length === 0) return
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setQuick({ ...quick, index: (quick.index + delta + quickResults.length) % quickResults.length })
      return
    }
    if (event.key === 'Enter') {
      const selected = quickResults[Math.min(quick.index, quickResults.length - 1)]
      if (selected !== undefined) {
        event.preventDefault()
        openFileNow(selected)
      }
    }
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (quick !== null || confirmDialog !== null || typecheckDialogOpen) return
    const pluginCommand = editorCommands.find(command => command.shortcut !== undefined && editorCommandMatchesShortcut(command.shortcut, event))
    if (pluginCommand !== undefined) {
      event.preventDefault()
      event.stopPropagation()
      void runEditorCommand(pluginCommand)
      return
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (event.shiftKey) {
      if (key === 'f') {
        event.preventDefault()
        event.stopPropagation()
        setSidebarSearchOpen(true)
        setSearchFocusSignal(value => value + 1)
      }
      return
    }
    if (key === 'p') {
      event.preventDefault()
      event.stopPropagation()
      void openQuick()
      return
    }
    if (key === 's') {
      const target = event.target as HTMLElement | null
      if (target?.closest('.cm-editor') !== null && target !== null) return
      const active = stateRef.current.active
      if (active === null) return
      event.preventDefault()
      event.stopPropagation()
      void saveFile(active)
    }
  }

  const active = state.active === null ? undefined : state.files[state.active]
  const activePath = state.active
  const activeText = active !== undefined && active.kind === 'text' && activePath !== null ? active : undefined
  const activePreviewKind = activePath === null ? null : previewKindFor(activePath)
  const activeImagePreview = activePreviewKind === 'image' && activePath !== null
    ? ideImagePreviewFor(activePath, imagePreviewContributions)
    : undefined
  const previewMode = activeText?.viewMode ?? (activePath === null ? 'source' : defaultPreviewMode(activePath))
  const previewActive = activePath !== null && activePreviewKind !== null && (
    activePreviewKind === 'image'
      ? active !== undefined && active.kind !== 'error'
      : activeText !== undefined && previewMode === 'preview'
  )
  const editorCommands = useMemo(() => {
    if (activePath === null || activeText === undefined) return []
    const context = {
      path: activePath,
      extension: fileLanguageKey(activePath),
      content: activeText.content,
      root: state.target?.root ?? null,
    }
    return editorContributions.flatMap(contribution => contribution.commands ?? []).filter(command => command.when?.(context) ?? true)
  }, [activePath, activeText, editorContributions, state.target?.root])
  const dirty = activeText !== undefined && activeText.content !== activeText.saved
  const changedKey = Object.entries(state.files)
    .filter(([, buffer]) => buffer.kind === 'text' && buffer.changedLines.length > 0)
    .map(([path]) => path)
    .join('\0')
  const changedPaths = useMemo(
    () => new Set<string>(changedKey === '' ? [] : changedKey.split('\0')),
    [changedKey],
  )
  const treeCopy = useMemo(() => ({
    emptyRoot: t('emptyRoot'),
    loading: t('loading'),
    readFailed: t('dirFailed'),
    retry: t('retry'),
    changed: t('conflict'),
    newFile: t('newFile'),
    newFolder: t('newFolder'),
    rename: t('rename'),
    root: t('root'),
  }), [t])
  const openTreeFile = useCallback((path: string): void => {
    setReveal(null)
    void loadFile(path)
  }, [loadFile])
  const retryTreeDir = useCallback((path: string): void => { void loadDir(path) }, [loadDir])
  const selectRootDirectory = useCallback((): void => { setSelectedDirectory('') }, [])

  const launchFolder = useCallback(async (path: string): Promise<void> => {
    if (stateRef.current.target !== null && sameFolderPath(stateRef.current.target.root, path)) {
      setFolderFlow(null)
      pushNotice('folderAlreadyOpen', t('folderAlreadyOpen'))
      return
    }
    setFolderFlow({ busy: true })
    const outcome = await openFolderInNewWindow(path, folderServices)
    if (!outcome.ok) {
      setFolderFlow(null)
      failNotice(t('openFolderFailed'), outcome.error)
      return
    }
    rememberFolder(path)
    setFolderFlow(null)
    pushNotice('folderOpened', `${t('folderOpened')}: ${workspaceFolderName(path)}`)
  }, [failNotice, folderServices, pushNotice, rememberFolder, t])

  const chooseFolder = useCallback((): void => {
    if (folderFlow?.busy === true) return
    setFolderFlow({ busy: true })
    void (async () => {
      const picked = await api.pickFolder(sessionId)
      if (!picked.ok) {
        setFolderFlow(null)
        failNotice(t('openFolderFailed'), picked.error.message)
        return
      }
      if (picked.value.path === null) {
        setFolderFlow(null)
        return
      }
      await launchFolder(picked.value.path)
    })()
  }, [api, failNotice, folderFlow?.busy, launchFolder, sessionId, t])

  return (
    <div
      className={`gps-ide${state.target?.remote === true ? ' is-remote' : ''}${profileBackground === undefined ? '' : ' has-profileBackground'}`}
      style={profileBackground}
      onKeyDownCapture={handleKeyDown}
      tabIndex={-1}
    >
      <style>{cssText}</style>
      <header className="gps-ide-header">
        <div className="gps-ide-headerTarget">
          {state.target === null ? (
            <span
              className="gps-ide-workspaceName"
              title={workspaceTitle}
            >{workspaceTitle || t('workspace')}</span>
          ) : (
            <WorkspaceFolderMenu
              root={state.target.root}
              recentFolders={recentFolders}
              disabled={folderFlow?.busy === true}
              t={t}
              onOpenFolder={chooseFolder}
              onOpenRecent={path => { void launchFolder(path) }}
            />
          )}
          {state.target !== null && (
            <span className={`gps-ide-hostBadge${state.target.remote ? ' is-remote' : ''}`}>
              {state.target.remote ? `${t('remote')} · ${state.target.hostLabel}` : t('local')}
            </span>
          )}
        </div>
        <div className="gps-ide-headerActions">
          <button
            className="gps-ide-headerButton"
            onClick={() => { void openQuick() }}
            disabled={state.target === null}
            title={`${t('quickOpen')} (Ctrl+P)`}
            aria-label={`${t('quickOpen')} (Ctrl+P)`}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="4.25" stroke="currentColor" strokeWidth="1.4" />
              <path d="m10.2 10.2 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span>{t('quickOpen')}</span>
            <kbd>Ctrl P</kbd>
          </button>
        </div>
      </header>

      {state.targetLoading && state.target === null && (
        <div className="gps-ide-centerState">{t('loading')}</div>
      )}
      {state.targetError !== null && (
        <div className="gps-ide-centerState">
          <div className="gps-ide-stateTitle">{t('loadFailed')}</div>
          <div className="gps-ide-stateText">{state.targetError}</div>
          <button className="gps-ide-button" onClick={() => setTargetAttempt(attempt => attempt + 1)}>{t('retry')}</button>
        </div>
      )}

      {state.target !== null && state.targetError === null && (
        <div className="gps-ide-body">
          <aside className="gps-ide-sidebar">
            {sidebarSearchOpen ? (
              <SearchPanel
                api={api}
                sessionId={sessionId}
                t={t}
                focusSignal={searchFocusSignal}
                onBack={() => setSidebarSearchOpen(false)}
                onOpenMatch={match => { void openFileAt(match.path, match.line, match.column) }}
              />
            ) : (<>
            <div className="gps-ide-explorerHeader">
              <span className="gps-ide-explorerTitle" title={t('files')}>{t('files')}</span>
              <div className="gps-ide-explorerActions">
                <button
                  type="button"
                  className="gps-ide-explorerAction"
                  title={`${t('search')} (Ctrl+Shift+F)`}
                  aria-label={`${t('search')} (Ctrl+Shift+F)`}
                  onClick={() => {
                    setSidebarSearchOpen(true)
                    setSearchFocusSignal(value => value + 1)
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.25" stroke="currentColor" strokeWidth="1.4" />
                    <path d="m10.2 10.2 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="gps-ide-explorerAction"
                  title={t('newFile')}
                  aria-label={t('newFile')}
                  onClick={() => newFile()}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M8 3.25v9.5M3.25 8h9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="gps-ide-explorerAction"
                  title={t('newFolder')}
                  aria-label={t('newFolder')}
                  onClick={() => newFolder()}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M2.25 4.6c0-.47.38-.85.85-.85h3.05l1.3 1.5h4.45c.47 0 .85.38.85.85v5.65c0 .47-.38.85-.85.85H3.1a.85.85 0 0 1-.85-.85V4.6Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                    <path d="M8 7v3.2M6.4 8.6h3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="gps-ide-explorerAction"
                  title={t('refresh')}
                  aria-label={t('refresh')}
                  onClick={() => { void refreshAll() }}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M13 7.2A5.1 5.1 0 1 0 12 11.4M13 3.6v3.8H9.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="gps-ide-explorerAction"
                  title={t('collapseFolders')}
                  aria-label={t('collapseFolders')}
                  onClick={collapseAll}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="m4.5 2.5 3.5 3.5 3.5-3.5M4.5 13.5 8 10l3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
            <div
              className="gps-ide-treeScroll"
              onClick={event => {
                if (event.target instanceof Element && event.target.closest('button, input, .gps-ide-treeRow') !== null) return
                setSelectedDirectory('')
              }}
              onContextMenu={event => {
                if (event.defaultPrevented) return
                event.preventDefault()
                openTreeMenu(null, { x: event.clientX, y: event.clientY })
              }}
            >
              <FileTree
                entries={state.dirEntries}
                expanded={state.expanded}
                loading={state.dirLoading}
                errors={state.dirErrors}
                activePath={state.active}
                selectedDirectory={selectedDirectory}
                rootName={workspaceFolderName(state.target.root) || t('workspace')}
                changedPaths={changedPaths}
                closing={closingDirs}
                copy={treeCopy}
                draft={draft}
                onToggle={toggleDir}
                onOpen={openTreeFile}
                onRename={renameFile}
                onDelete={deleteEntry}
                onMove={moveEntry}
                onDragOut={beginOsDrag}
                onImportExternal={importExternal}
                onMenu={openTreeMenu}
                onSelectRoot={selectRootDirectory}
                onDraftChange={changeDraft}
                onDraftSubmit={() => { void submitDraft() }}
                onDraftCancel={cancelDraft}
                onDraftBlur={blurDraft}
                onRetry={retryTreeDir}
              />
            </div>
            </>)}
            {profileSkin !== null && <ProfileChip skin={profileSkin} label={t('profile')} />}
          </aside>

          <section className="gps-ide-main">
            <div ref={tabsRef} className="gps-ide-tabs" role="tablist" aria-label={t('files')}>
              {state.tabs.map((path, index) => {
                const buffer = state.files[path]
                const isDirty = buffer !== undefined && buffer.kind === 'text' && buffer.content !== buffer.saved
                const isChanged = buffer !== undefined && buffer.kind === 'text' && buffer.changedLines.length > 0
                return (
                  <div
                    key={path}
                    className={`gps-ide-tab${state.active === path ? ' is-active' : ''}${isChanged ? ' is-changed' : ''}`}
                    onAuxClick={event => {
                      if (event.button !== 1) return
                      event.preventDefault()
                      closeTab(path)
                    }}
                    onContextMenu={event => {
                      event.preventDefault()
                      openTabMenu(path, event.clientX, event.clientY)
                    }}
                  >
                    <button
                      className="gps-ide-tabButton"
                      role="tab"
                      aria-selected={state.active === path}
                      tabIndex={state.active === path || state.active === null && index === 0 ? 0 : -1}
                      title={path}
                      onClick={() => activateTab(path)}
                      onKeyDown={event => handleTabKey(event, path)}
                    >
                      <FileIcon name={basename(path)} />
                      <span className="gps-ide-tabName">{basename(path)}</span>
                      {isDirty && <span className="gps-ide-dirtyMark" aria-label={t('unsaved')}>●</span>}
                      {isChanged && !isDirty && <span className="gps-ide-changedMark" aria-label={t('conflict')}>●</span>}
                    </button>
                    <button
                      className="gps-ide-tabClose"
                      aria-label={`${t('closeTab')}: ${path}`}
                      title={t('closeTab')}
                      onClick={() => closeTab(path)}
                    >×</button>
                  </div>
                )
              })}
            </div>
            <div className="gps-ide-editorStage">
              <div
                className={`gps-ide-codeWindow${focusMode ? ' is-focus' : ''}${activeText === undefined && !previewActive ? ' is-veiled' : ''}${previewActive ? ' is-preview' : ''}`}
                aria-hidden={activeText === undefined && !previewActive ? true : undefined}
              >
                {activeText !== undefined && activePath !== null && (
                  <>
                    <div className="gps-ide-fileHeader">
                      <span className="gps-ide-breadcrumbs" title={activePath}>
                        <FileIcon name={basename(activePath)} size={13} />
                        <span className="gps-ide-breadcrumbText">{activePath.split('/').join('  ›  ')}</span>
                      </span>
                      {editorCommands.map(command => (
                        <button
                          key={command.id}
                          type="button"
                          className="gps-ide-windowButton"
                          title={command.title ?? command.label}
                          onClick={() => { void runEditorCommand(command) }}
                        >{command.label}</button>
                      ))}
                      {activePreviewKind !== null && activePreviewKind !== 'image' && (
                        <button
                          type="button"
                          className={`gps-ide-windowButton${previewActive ? ' is-active' : ''}`}
                          aria-pressed={previewActive}
                          onClick={() => setPreviewMode(activePath, previewActive ? 'source' : 'preview')}
                        >{previewActive ? t('source') : t('preview')}</button>
                      )}
                      <button
                        type="button"
                        className={`gps-ide-windowButton${focusMode ? ' is-active' : ''}`}
                        aria-pressed={focusMode}
                        onClick={() => setFocusMode(previous => !previous)}
                      >{t('focus')}</button>
                      <button type="button" className="gps-ide-windowButton" onClick={() => { void copyActive(activePath) }}>{t('copy')}</button>
                      <button className="gps-ide-saveButton" onClick={() => { void saveFile(activePath) }} disabled={activeText.saving === true || (!dirty && activeText.conflict !== true)}>
                        {activeText.saving === true ? t('saving') : dirty || activeText.conflict === true ? t('unsaved') : t('save')}
                      </button>
                    </div>
                    {(activeText.conflict === true || activeText.saveError !== null && activeText.saveError !== undefined) && (
                      <div className="gps-ide-banner" role="alert">
                        <div>
                          <strong>{activeText.conflict === true ? t('conflict') : t('saveFailed')}</strong>
                          <span>{activeText.conflict === true ? ` ${t('conflictHint')}` : activeText.saveError}</span>
                        </div>
                        {activeText.conflict === true && (
                          <div className="gps-ide-bannerActions">
                            <button className="gps-ide-button" onClick={() => {
                              setConfirmDialog({
                                message: t('unsavedClose'),
                                actions: [{
                                  label: t('reloadFromDisk'),
                                  run: () => {
                                    void loadFile(activePath, true).then(() => { pushNotice('fileChanged', t('fileChanged')) })
                                  },
                                }],
                              })
                            }}>{t('reloadFromDisk')}</button>
                            <button className="gps-ide-button is-danger" onClick={() => {
                              setConfirmDialog({
                                message: t('conflictHint'),
                                actions: [{
                                  label: t('overwrite'),
                                  tone: 'danger',
                                  run: async () => { await saveFile(activePath, true) },
                                }],
                              })
                            }}>{t('overwrite')}</button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
                <div className="gps-ide-editorWrap">
                  <CodeEditor
                    path={activeText === undefined ? null : activePath}
                    value={activeText?.content ?? ''}
                    openPaths={state.tabs}
                    changedLines={activeText?.changedLines ?? NO_CHANGED_LINES}
                    reveal={reveal}
                    onChange={content => { if (activePath !== null) updateContent(activePath, content) }}
                    onSave={() => { if (activePath !== null) void saveFile(activePath) }}
                    onCursor={setCursor}
                    onDefinition={(fromPath, content, position) => { void goToDefinition(fromPath, content, position) }}
                    onDefinitionHover={hoverDefinition}
                  />
                  {previewActive && activePath !== null && activePreviewKind !== null && (
                    <PreviewPane
                      api={api}
                      sessionId={sessionId}
                      path={activePath}
                      content={activeText?.content ?? ''}
                      kind={activePreviewKind}
                      imagePreview={activeImagePreview}
                      t={t}
                      onOpenWorkspaceFile={target => {
                        setReveal(null)
                        void loadFile(target)
                      }}
                    />
                  )}
                </div>
              </div>
              {active === undefined && (
                <div className="gps-ide-centerState gps-ide-editorEmpty gps-ide-editorOverlay">
                  <div className="gps-ide-emptyMark">{'</>'}</div>
                  <div className="gps-ide-stateTitle">{t('emptyEditor')}</div>
                  <div className="gps-ide-stateText">{t('emptyEditorHint')}</div>
                </div>
              )}
              {!previewActive && active !== undefined && active.kind === 'loading' && (
                <div className="gps-ide-centerState gps-ide-editorOverlay">{t('loading')}</div>
              )}
              {active !== undefined && active.kind === 'error' && (
                <div className="gps-ide-centerState gps-ide-editorOverlay">
                  <div className="gps-ide-stateTitle">{t('loadFileFailed')}</div>
                  <div className="gps-ide-stateText">{active.message}</div>
                  {activePath !== null && (
                    <button className="gps-ide-button" onClick={() => { void loadFile(activePath, true) }}>{t('retry')}</button>
                  )}
                </div>
              )}
              {!previewActive && active !== undefined && (active.kind === 'binary' || active.kind === 'too-large') && (
                <div className="gps-ide-centerState gps-ide-editorOverlay">
                  <div className="gps-ide-stateTitle">{active.kind === 'binary' ? t('binaryFile') : t('tooLargeFile')}</div>
                  {active.size !== undefined && <div className="gps-ide-stateText">{active.size.toLocaleString()} bytes</div>}
                </div>
              )}
            </div>
            <div
              ref={panelDock}
              className={`gps-ide-panelDock${panelOpen ? ' is-open' : ''}`}
              style={{ '--gps-ide-panel-height': `${panelHeight}px` } as CSSProperties}
              aria-hidden={!panelOpen}
            >
              <div className="gps-ide-panelClip">
                <div
                  className="gps-ide-panelResizer"
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={t('resizePanel')}
                  aria-valuemin={PANEL_MIN_HEIGHT}
                  aria-valuemax={panelMaxHeight(viewportHeight)}
                  aria-valuenow={clampPanelHeight(panelHeight, viewportHeight)}
                  tabIndex={panelOpen ? 0 : -1}
                  title={t('resizePanel')}
                  onPointerDown={startPanelResize}
                  onKeyDown={resizePanelByKey}
                  onDoubleClick={resetPanelHeight}
                />
                <IdeBottomPanel
                  visible={panelOpen}
                  tab={panelTab}
                  t={t}
                  onChangeTab={openPanel}
                  onClose={() => setPanelOpen(false)}
                  terminals={terminalTabs}
                  activeTerminalId={activeTerminalId}
                  onActivateTerminal={activateTerminal}
                  onCloseTerminal={closeTerminal}
                  onNewTerminal={newTerminal}
                  consoleEntries={consoleEntries}
                  onClearConsole={() => setConsoleEntries([])}
                  ports={ports}
                  onRefreshPorts={() => { void refreshPorts() }}
                  problems={problems}
                  onOpenDiagnostic={(path, line, column) => { void openFileAt(path, line, column) }}
                />
              </div>
            </div>
            <EnvironmentStatusBar
              api={api}
              sessionId={sessionId}
              root={state.target.root}
              t={t}
              checkSignal={checkSignal}
              environmentSignal={environmentSignal}
              onOpenDiagnostic={(path, line, column) => { void openFileAt(path, line, column) }}
              onCheckResult={handleCheckResult}
              onDialogOpenChange={setTypecheckDialogOpen}
            />
          </section>
        </div>
      )}

      {notice !== null && (
        <NoticeToast
          key={notice.id}
          notice={notice}
          settings={notificationSettings}
          t={t}
          onDismiss={dismissNotice}
          onSettingsChange={setNotificationSettings}
        />
      )}
      <ExplorerMenu
        menu={treeMenu}
        t={t}
        onClose={closeTreeMenu}
        onNewFile={newFile}
        onNewFolder={newFolder}
        onRename={renameFile}
        onDuplicate={entry => { void duplicateFile(entry) }}
        onRemove={deleteEntry}
        onCopyPath={copyPath}
        onCopyRelativePath={copyRelativePath}
        onReveal={entry => { void revealEntry(entry) }}
        onRefresh={() => { void refreshAll() }}
        onCollapseAll={collapseAll}
      />
      <TabMenu
        menu={tabMenu}
        t={t}
        onClose={closeTabMenu}
        onCommand={handleTabMenuCommand}
      />

      {confirmDialog !== null && (
        <div
          className="gps-ide-dialogBackdrop"
          onMouseDown={event => { if (!confirmBusy && event.target === event.currentTarget) setConfirmDialog(null) }}
        >
          <div
            className="gps-ide-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-label={confirmDialog.title ?? t('confirm')}
            tabIndex={-1}
            onKeyDown={event => {
              trapDialogFocus(event)
              if (event.key === 'Escape' && !confirmBusy) {
                event.preventDefault()
                event.stopPropagation()
                setConfirmDialog(null)
              }
            }}
          >
            {confirmDialog.title !== undefined && <div className="gps-ide-dialogTitle">{confirmDialog.title}</div>}
            <div className="gps-ide-dialogMessage">{confirmDialog.message}</div>
            <div className="gps-ide-dialogActions">
              <button type="button" autoFocus disabled={confirmBusy} className="gps-ide-button" onClick={() => setConfirmDialog(null)}>{t('cancel')}</button>
              {confirmDialog.actions.map(action => (
                <button
                  key={action.label}
                  type="button"
                  disabled={confirmBusy}
                  className={`gps-ide-button${action.tone === 'danger' ? ' is-danger' : action.tone === 'primary' ? ' is-primary' : ''}`}
                  onClick={() => { void runConfirmAction(action) }}
                >{action.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {quick !== null && (
        <div
          className="gps-ide-quickBackdrop"
          onMouseDown={event => { if (event.target === event.currentTarget) closeQuick() }}
        >
          <div className="gps-ide-quick" role="dialog" aria-modal="true" aria-label={t('quickOpen')} onKeyDown={handleQuickKey}>
            <div className="gps-ide-quickTop">
              <span className="gps-ide-quickMark">⌕</span>
              <input
                className="gps-ide-quickInput"
                autoFocus
                value={quick.query}
                placeholder={t('quickOpenPlaceholder')}
                onChange={event => setQuick({ ...quick, query: event.target.value, index: 0 })}
                aria-label={t('quickOpenPlaceholder')}
              />
            </div>
            {quick.status === 'loading' && <div className="gps-ide-quickMessage">{t('loading')}</div>}
            {quick.status === 'error' && <div className="gps-ide-quickMessage">{t('quickOpenFailed')}: {quick.message}</div>}
            {quick.status === 'ready' && quickResults.length === 0 && (
              <div className="gps-ide-quickMessage">{t('quickOpenEmpty')}</div>
            )}
            {quick.status === 'ready' && quickResults.length > 0 && (
              <div className="gps-ide-quickResults" role="listbox">
                {quickResults.map((path, index) => (
                  <button
                    key={path}
                    role="option"
                    aria-selected={index === quick.index}
                    title={path}
                    className={`gps-ide-quickResult${index === quick.index ? ' is-selected' : ''}`}
                    onMouseEnter={() => setQuick({ ...quick, index })}
                    onClick={() => openFileNow(path)}
                  >
                    <FileIcon name={basename(path)} />
                    <span className="gps-ide-quickName"><FuzzyText text={basename(path)} query={quick.query} /></span>
                    <span className="gps-ide-quickDir"><FuzzyText text={path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.'} query={quick.query} /></span>
                  </button>
                ))}
              </div>
            )}
            <div className="gps-ide-quickFooter">
              {t('quickOpenHint')}
              {quick.truncated && <span> · {quick.paths.length}+</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
