import { useEffect, useRef, useSyncExternalStore, type ReactElement } from 'react'
import type { IdePortInfo, IdeTypecheckResult } from '../types.ts'
import type { TerminalViewHandle } from './terminal-api.ts'
import { IdeTerminal } from './IdeTerminal.tsx'
import { ProblemsPanel } from './ProblemsPanel.tsx'

export type IdePanelTab = 'terminal' | 'console' | 'problems' | 'ports'

export interface IdeConsoleEntry {
  readonly id: number
  readonly time: string
  readonly level: 'info' | 'warn' | 'error'
  readonly message: string
}

export interface IdePortsView {
  readonly status: 'idle' | 'loading' | 'ready' | 'error'
  readonly items: readonly IdePortInfo[]
  readonly message?: string | undefined
  readonly updatedAt?: number | undefined
}

export interface IdeTerminalInstance {
  readonly id: string
  readonly view: TerminalViewHandle
  readonly label: string
}

interface IdeBottomPanelProps {
  readonly visible: boolean
  readonly tab: IdePanelTab
  readonly t: (key: string) => string
  readonly onChangeTab: (tab: IdePanelTab) => void
  readonly onClose: () => void
  readonly terminals: readonly IdeTerminalInstance[]
  readonly activeTerminalId: string | null
  readonly onActivateTerminal: (id: string) => void
  readonly onCloseTerminal: (id: string) => void
  readonly onNewTerminal: () => void
  readonly consoleEntries: readonly IdeConsoleEntry[]
  readonly onClearConsole: () => void
  readonly ports: IdePortsView
  readonly onRefreshPorts: () => void
  readonly problems: IdeTypecheckResult | null
  readonly onOpenDiagnostic: (path: string, line: number, column: number) => void
}

function TerminalTabItem({ terminal, active, t, onActivate, onClose }: {
  readonly terminal: IdeTerminalInstance
  readonly active: boolean
  readonly t: (key: string) => string
  readonly onActivate: () => void
  readonly onClose: () => void
}): ReactElement {
  const state = useSyncExternalStore(terminal.view.state.subscribe, terminal.view.state.getSnapshot)
  const label = state.title?.trim() || state.info?.title?.trim() || terminal.label
  return (
    <div className={`gps-ide-terminalTab${active ? ' is-active' : ''}`}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        className="gps-ide-terminalTabButton"
        title={label}
        onClick={onActivate}
      >
        <span className="gps-ide-terminalTabLabel">{label}</span>
      </button>
      <button
        type="button"
        className="gps-ide-terminalTabClose"
        aria-label={`${t('closeTerminal')}: ${label}`}
        title={t('closeTerminal')}
        onClick={onClose}
      >×</button>
    </div>
  )
}

function TerminalPanelActions({ view, t, onNewTerminal }: {
  readonly view: TerminalViewHandle
  readonly t: (key: string) => string
  readonly onNewTerminal: () => void
}): ReactElement {
  const state = useSyncExternalStore(view.state.subscribe, view.state.getSnapshot)
  const retry = state.phase === 'disconnected' || state.phase === 'failed'
  const ended = state.info?.state === 'exited' || state.phase === 'closed' || state.issue === 'missingTerminal'
  const canNew = ended || state.issue === 'missingTerminal'
  return (
    <>
      {retry && (
        <button type="button" className="gps-ide-panelButton" onClick={() => {
          if (state.info === undefined) void view.refresh()
          else view.connect()
        }}>{state.info === undefined ? t('retry') : t('reconnect')}</button>
      )}
      {canNew && <button type="button" className="gps-ide-panelButton" onClick={onNewTerminal}>{t('newTerminal')}</button>}
    </>
  )
}

export function IdeBottomPanel({
  visible, tab, t, onChangeTab, onClose, terminals, activeTerminalId, onActivateTerminal, onCloseTerminal,
  onNewTerminal, consoleEntries, onClearConsole, ports, onRefreshPorts, problems, onOpenDiagnostic,
}: IdeBottomPanelProps): ReactElement {
  const consoleList = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const element = consoleList.current
    if (tab === 'console' && element !== null) element.scrollTop = element.scrollHeight
  }, [consoleEntries.length, tab])

  const tabs: readonly { readonly id: IdePanelTab; readonly label: string; readonly count?: number | undefined }[] = [
    { id: 'terminal', label: t('terminal') },
    { id: 'console', label: t('console'), count: consoleEntries.length },
    { id: 'problems', label: t('problems'), count: problems?.errors ?? 0 },
    { id: 'ports', label: t('ports'), count: ports.items.length > 0 ? ports.items.length : undefined },
  ]
  const hasPorts = ports.items.length > 0
  const activeTerminal = terminals.find(terminal => terminal.id === activeTerminalId) ?? null
  return (
    <section className="gps-ide-bottomPanel" aria-label={t('panel')}>
      <header className="gps-ide-panelHeader">
        <span className="gps-ide-panelDots" aria-hidden="true"><i /><i /><i /></span>
        <div className="gps-ide-panelTabs" role="tablist" aria-label={t('panel')}>
          {tabs.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`gps-ide-panelTab${tab === item.id ? ' is-active' : ''}`}
              onClick={() => onChangeTab(item.id)}
            >
              {item.label}
              {item.count !== undefined && item.count > 0 && <span className="gps-ide-panelBadge">{item.count}</span>}
            </button>
          ))}
        </div>
        <div className="gps-ide-panelHeaderActions">
          {tab === 'terminal' && activeTerminal !== null && (
            <TerminalPanelActions view={activeTerminal.view} t={t} onNewTerminal={onNewTerminal} />
          )}
          {tab === 'console' && (
            <button type="button" className="gps-ide-panelButton" onClick={onClearConsole} disabled={consoleEntries.length === 0}>
              {t('clear')}
            </button>
          )}
          {tab === 'ports' && (
            <button
              type="button"
              className="gps-ide-panelButton"
              onClick={onRefreshPorts}
              aria-busy={ports.status === 'loading'}
            >
              {t('refresh')}
            </button>
          )}
          <button type="button" className="gps-ide-panelButton" onClick={onClose} title={t('hide')}>{t('hide')}</button>
        </div>
      </header>
      <div className="gps-ide-panelPanes">
        <div className="gps-ide-terminalPane gps-ide-panelPane" hidden={tab !== 'terminal'}>
          <div className="gps-ide-terminalTabs" role="tablist" aria-label={t('terminal')}>
            {terminals.map(terminal => (
              <TerminalTabItem
                key={terminal.id}
                terminal={terminal}
                active={terminal.id === activeTerminalId}
                t={t}
                onActivate={() => onActivateTerminal(terminal.id)}
                onClose={() => onCloseTerminal(terminal.id)}
              />
            ))}
            <button
              type="button"
              className="gps-ide-terminalAdd"
              aria-label={t('newTerminal')}
              title={t('newTerminal')}
              onClick={onNewTerminal}
            >+</button>
          </div>
          <div className="gps-ide-terminalViews">
            {terminals.map(terminal => (
              <div key={terminal.id} className="gps-ide-terminalInstance" hidden={terminal.id !== activeTerminalId}>
                <IdeTerminal
                  view={terminal.view}
                  t={t}
                  active={visible && tab === 'terminal' && terminal.id === activeTerminalId}
                  hideHeader
                  onHide={onClose}
                  onNewTerminal={onNewTerminal}
                />
              </div>
            ))}
            {terminals.length === 0 && (
              <div className="gps-ide-panelEmpty">
                <button type="button" className="gps-ide-panelButton" onClick={onNewTerminal}>{t('newTerminal')}</button>
              </div>
            )}
          </div>
        </div>
        <div className="gps-ide-console gps-ide-panelPane" hidden={tab !== 'console'} ref={consoleList} aria-live="polite">
          {consoleEntries.length === 0 && <div className="gps-ide-panelEmpty">{t('noConsoleMessages')}</div>}
          {consoleEntries.map(entry => (
            <div key={entry.id} className={`gps-ide-consoleLine is-${entry.level}`}>
              <span className="gps-ide-consoleTime">{entry.time}</span>
              <span className="gps-ide-consoleLevel">{entry.level}</span>
              <span className="gps-ide-consoleMessage">{entry.message}</span>
            </div>
          ))}
        </div>
        <div className="gps-ide-problems gps-ide-panelPane" hidden={tab !== 'problems'}>
          <ProblemsPanel problems={problems} t={t} onOpenDiagnostic={onOpenDiagnostic} />
        </div>
        <div className="gps-ide-ports gps-ide-panelPane" hidden={tab !== 'ports'} aria-busy={ports.status === 'loading'}>
          {ports.status !== 'error' && !hasPorts && (
            <div className="gps-ide-panelEmpty">
              {ports.status === 'ready' || ports.updatedAt !== undefined ? t('noListeningPorts') : t('listingPorts')}
            </div>
          )}
          {ports.status === 'error' && !hasPorts && (
            <div className="gps-ide-panelEmpty is-error">
              {t('portListFailed')}{ports.message === undefined ? '' : `: ${ports.message}`}
            </div>
          )}
          {ports.status === 'error' && hasPorts && (
            <div className="gps-ide-portError">
              {t('portListFailed')}{ports.message === undefined ? '' : `: ${ports.message}`}
            </div>
          )}
          {hasPorts && (
            <>
              <div className="gps-ide-portRow is-header" aria-hidden="true">
                <span>{t('port')}</span>
                <span>{t('portProcess')}</span>
                <span>{t('portAddress')}</span>
              </div>
              {ports.items.map(port => (
                <div className="gps-ide-portRow" key={`${port.pid ?? 0}:${port.port}`}>
                  <span className="gps-ide-portNumber">{port.port}</span>
                  <span className="gps-ide-portProcess">
                    {port.process ?? '—'}
                    {port.pid !== undefined && <span className="gps-ide-portPid">{port.pid}</span>}
                  </span>
                  <span className="gps-ide-portAddress">{port.addresses.join(', ')}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
