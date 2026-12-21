import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import xtermCss from '@xterm/xterm/css/xterm.css'
import type { TerminalViewHandle, TerminalViewState } from './terminal-api.ts'

type Translate = (key: string) => string

interface IdeTerminalProps {
  readonly view: TerminalViewHandle
  readonly t: Translate
  readonly onHide: () => void
  readonly onNewTerminal: () => void
  readonly hideHeader?: boolean
  readonly active?: boolean
}

function resolvedColor(node: HTMLElement, variable: string, fallback: string): string {
  const probe = document.createElement('span')
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  probe.style.pointerEvents = 'none'
  probe.style.color = `var(${variable})`
  node.appendChild(probe)
  const value = getComputedStyle(probe).color
  probe.remove()
  return value === '' || value === 'rgba(0, 0, 0, 0)' ? fallback : value
}

function statusText(state: TerminalViewState, t: Translate): string | null {
  if (state.phase === 'loading' || state.phase === 'creating' || state.phase === 'connecting') {
    return t('terminalStarting')
  }
  if (state.phase === 'disconnected') return t('disconnected')
  if (state.phase === 'failed') return t('terminalFailed')
  if (state.phase === 'closed') return t('terminalClosed')
  if (state.info?.state === 'exited') {
    return `${t('terminalExited')} · ${state.info.exitCode ?? '—'}`
  }
  if (state.info?.state === 'failed') return state.info.error ?? t('terminalFailed')
  return null
}

function FitTerminal(terminal: Terminal, fit: FitAddon, state: TerminalViewState, view: TerminalViewHandle): void {
  const dimensions = fit.proposeDimensions()
  const environment = state.environment
  if (dimensions === undefined || environment === undefined) return
  const cols = Math.min(dimensions.cols, environment.maxCols)
  const rows = Math.min(dimensions.rows, environment.maxRows)
  if (cols < 2 || rows < 1) return
  if (terminal.cols !== cols || terminal.rows !== rows) terminal.resize(cols, rows)
  if (state.writable) view.resize(cols, rows)
}

export function IdeTerminal({
  view, t, onHide, onNewTerminal, hideHeader = false, active = true,
}: IdeTerminalProps): ReactElement {
  const state = useSyncExternalStore(view.state.subscribe, view.state.getSnapshot)
  const screen = useRef<HTMLDivElement | null>(null)
  const terminal = useRef<Terminal | null>(null)
  const fit = useRef<FitAddon | null>(null)
  const lastRevision = useRef(0)
  const stateRef = useRef(state)
  const activeRef = useRef(active)
  const translate = useRef(t)
  stateRef.current = state
  activeRef.current = active
  translate.current = t

  useEffect(() => view.mount(), [view])

  useLayoutEffect(() => {
    const node = screen.current
    if (node === null) return
    const background = resolvedColor(node, '--dsw-alias-bg-layer-1', '#111113')
    const foreground = resolvedColor(node, '--dsw-alias-label-primary', '#d6dbe5')
    const accent = resolvedColor(node, '--dsw-alias-state-business-primary', '#6ea8fe')
    const mono = getComputedStyle(node).getPropertyValue('--dsw-font-mono').trim()
    const fontFamily = mono === '' || mono.includes('var(')
      ? 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace'
      : `${mono}, ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`
    const xterm = new Terminal({
      cursorBlink: true,
      fontFamily,
      fontSize: 13,
      fontWeight: '400',
      lineHeight: 1.7,
      scrollback: stateRef.current.environment?.scrollback ?? 1000,
      theme: {
        background,
        foreground,
        cursor: accent,
        cursorAccent: background,
        selectionBackground: 'rgba(110, 168, 254, 0.28)',
      },
    })
    const fitAddon = new FitAddon()
    xterm.loadAddon(fitAddon)
    xterm.open(node)
    xterm.textarea?.setAttribute('aria-label', translate.current('terminal'))
    terminal.current = xterm
    fit.current = fitAddon
    lastRevision.current = 0
    const data = xterm.onData(input => { view.write(input, true) })
    const measure = (): void => {
      if (!activeRef.current || node.clientWidth === 0 || node.clientHeight === 0) return
      FitTerminal(xterm, fitAddon, stateRef.current, view)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    const frame = window.requestAnimationFrame(measure)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      data.dispose()
      xterm.dispose()
      terminal.current = null
      fit.current = null
    }
  }, [view])

  useEffect(() => {
    terminal.current?.textarea?.setAttribute('aria-label', t('terminal'))
  }, [t])

  useLayoutEffect(() => {
    const xterm = terminal.current
    if (xterm === null) return
    xterm.options.disableStdin = !state.writable
    if (!activeRef.current) return
    if (state.writable) {
      const addon = fit.current
      if (addon !== null) FitTerminal(xterm, addon, state, view)
      xterm.focus()
    } else if (state.info !== undefined) {
      xterm.resize(state.info.cols, state.info.rows)
    }
  }, [state.info, state.writable, view])

  useLayoutEffect(() => {
    if (!active) return
    const xterm = terminal.current
    const addon = fit.current
    if (xterm === null || addon === null) return
    const frame = window.requestAnimationFrame(() => {
      const current = stateRef.current
      xterm.options.disableStdin = !current.writable
      if (current.writable) {
        FitTerminal(xterm, addon, current, view)
        xterm.focus()
      } else if (current.info !== undefined) {
        xterm.resize(current.info.cols, current.info.rows)
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [active, view])

  useLayoutEffect(() => {
    const xterm = terminal.current
    const render = state.render
    if (xterm === null || render === undefined || render.revision <= lastRevision.current) return
    lastRevision.current = render.revision
    const frame = render.frame
    if (frame.type === 'snapshot') {
      xterm.reset()
      xterm.resize(frame.info.cols, frame.info.rows)
      xterm.write(frame.screen, () => view.acknowledge(render.revision))
    } else if (frame.type === 'output') {
      xterm.write(frame.data, () => view.acknowledge(render.revision))
    }
  }, [state.render, view])

  const status = statusText(state, t)
  const retry = state.phase === 'disconnected' || state.phase === 'failed'
  const ended = state.info?.state === 'exited' || state.phase === 'closed' || state.issue === 'missingTerminal'
  const canNew = ended || state.issue === 'missingTerminal'
  const error = state.phase === 'failed' || state.info?.state === 'failed' ? state.error ?? state.info?.error : undefined

  return (
    <section className="gps-ide-terminal" aria-label={t('terminal')}>
      <style>{xtermCss}</style>
      {!hideHeader && <div className="gps-ide-terminalHead">
        <span className="gps-ide-terminalDots" aria-hidden="true"><i /><i /><i /></span>
        <span className="gps-ide-terminalTitle">{t('terminal')}</span>
        <span className="gps-ide-terminalSpacer" />
        {retry && (
          <button type="button" className="gps-ide-terminalButton" onClick={() => {
            if (state.info === undefined) void view.refresh()
            else view.connect()
          }}>{state.info === undefined ? t('retry') : t('reconnect')}</button>
        )}
        {canNew && <button type="button" className="gps-ide-terminalButton" onClick={onNewTerminal}>{t('newTerminal')}</button>}
        <button type="button" className="gps-ide-terminalButton" onClick={onHide}>{t('hide')}</button>
      </div>}
      <div className="gps-ide-terminalBody">
        <div className="gps-ide-terminalScreen">
          <div className="gps-ide-terminalView" ref={screen} />
        </div>
        {status !== null && (
          <div className="gps-ide-terminalOverlay" role="status">
            <div>{status}</div>
            {error !== undefined && <div className="gps-ide-terminalError">{error}</div>}
          </div>
        )}
      </div>
    </section>
  )
}
