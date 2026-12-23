import {
  useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { CodeIdeRemote } from './api.ts'
import type { IdeConsoleEntry, IdePanelTab, IdePortsView } from './IdeBottomPanel.tsx'
import {
  freshTerminalTab, rememberTerminalTabs, storedPanelHeight, storedTerminalTabs,
  type TerminalTab, type Translate,
} from './ide-page-model.ts'
import {
  PANEL_HEIGHT_STORAGE_KEY, PANEL_MIN_HEIGHT, clampPanelHeight, defaultPanelHeight, panelMaxHeight,
} from './panel-size.ts'
import type { SidebarRightService, WebTerminalsService } from './terminal-api.ts'

export interface IdeTerminalDockOptions {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly visible: boolean
  readonly t: Translate
  readonly terminals: WebTerminalsService
  readonly sidebarRight: SidebarRightService
  readonly appendConsole: (level: IdeConsoleEntry['level'], message: string) => void
  readonly shortcutBlocked: boolean
}

export function useIdeTerminalDock({
  api, sessionId, visible, t, terminals, sidebarRight, appendConsole, shortcutBlocked,
}: IdeTerminalDockOptions) {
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
  const [ports, setPorts] = useState<IdePortsView>({ status: 'idle', items: [] })
  const portsToken = useRef(0)

  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_HEIGHT_STORAGE_KEY, String(panelHeight))
    } catch {}
  }, [panelHeight])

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
    if (!visible || shortcutBlocked) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      if (event.key.toLowerCase() !== 'j') return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) toggleTerminal()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [shortcutBlocked, toggleTerminal, visible])

  return {
    panelDock, panelOpen, panelTab, panelHeight, viewportHeight,
    terminalTabs, activeTerminalId, ports, refreshPorts,
    openPanel, startPanelResize, resizePanelByKey, resetPanelHeight,
    newTerminal, activateTerminal, closeTerminal, setPanelOpen,
  }
}
