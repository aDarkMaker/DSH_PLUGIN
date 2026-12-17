import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FC,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import type { GitWorkflowController, GitWorkflowState } from './controller.ts'
import type { GitWorkflowKey } from './locales.ts'
import { BranchesView } from './BranchesView.tsx'
import { ChangesView } from './ChangesView.tsx'
import { DiffDialog } from './DiffDialog.tsx'
import { GraphView } from './GraphView.tsx'
import { BranchIcon, ChevronIcon, RefreshIcon } from './icons.tsx'
import { MAX_DOCK_HEIGHT, MIN_DOCK_HEIGHT, type GitTab } from './preferences.ts'
import cssText from './styles.css'

type Translate = (key: GitWorkflowKey) => string
type DocumentPortalComponent = FC<{ readonly children?: ReactNode }>

const TABS: readonly { readonly id: GitTab; readonly label: GitWorkflowKey }[] = [
  { id: 'changes', label: 'tabChanges' },
  { id: 'branches', label: 'tabBranches' },
  { id: 'graph', label: 'tabGraph' },
]

export interface GitDockProps {
  readonly wide: boolean
  readonly controller: GitWorkflowController
  readonly toggleSidebar: () => void
  readonly t: Translate
  readonly useDocumentPortal?: (() => DocumentPortalComponent) | undefined
}

function viewportMaxHeight(): number {
  if (typeof window === 'undefined') return MAX_DOCK_HEIGHT
  return Math.min(MAX_DOCK_HEIGHT, Math.max(MIN_DOCK_HEIGHT, Math.floor(window.innerHeight * 0.45)))
}

function branchLabel(state: GitWorkflowState, t: Translate): string {
  const head = state.snapshot?.head
  if (head === undefined) return t('branchFallback')
  if (head.detached) return `${t('detached')}${head.oid === null ? '' : ` · ${head.oid.slice(0, 7)}`}`
  if (head.branch === null) return t('branchFallback')
  return head.branch
}

function stateMessage(snapshot: NonNullable<GitWorkflowState['snapshot']>, t: Translate): string {
  if (snapshot.state === 'not-repo') return t('notRepo')
  if (snapshot.state === 'git-unavailable') return t('gitUnavailable')
  if (snapshot.state === 'error') return snapshot.error?.message ?? t('loadFailed')
  return ''
}

function HeaderStatus({ state, t }: { readonly state: GitWorkflowState; readonly t: Translate }) {
  const snapshot = state.snapshot
  const head = snapshot?.head
  if (snapshot?.state === 'ok' && head !== undefined) {
    return (
      <>
        {snapshot.changes.length > 0 && <span className="gw-dirtyDot" aria-hidden="true" />}
        {head.upstream !== null && head.ahead > 0 && <span className="gw-headerDivergence" title="ahead">{`↑${head.ahead}`}</span>}
        {head.upstream !== null && head.behind > 0 && <span className="gw-headerDivergence" title="behind">{`↓${head.behind}`}</span>}
      </>
    )
  }
  return null
}

function Tabs({ state, controller, t }: {
  readonly state: GitWorkflowState
  readonly controller: GitWorkflowController
  readonly t: Translate
}) {
  const snapshot = state.snapshot
  const changes = snapshot?.changes.length ?? 0
  const localBranches = snapshot?.branches.filter(branch => !branch.remote).length ?? 0
  return (
    <div className="gw-tabs" role="tablist" aria-label={t('title')}>
      {TABS.map(({ id, label }) => {
        const selected = state.preferences.tab === id
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`gw-tab${selected ? ' gw-tabActive' : ''}`}
            onClick={() => controller.setTab(id)}
          >
            <span>{t(label)}</span>
            {id === 'changes' && changes > 0 && <span className="gw-tabCount">{changes}</span>}
            {id === 'branches' && localBranches > 0 && <span className="gw-tabCount">{localBranches}</span>}
          </button>
        )
      })}
    </div>
  )
}

function ExpandedBody({ state, controller, t, useDocumentPortal }: {
  readonly state: GitWorkflowState
  readonly controller: GitWorkflowController
  readonly t: Translate
  readonly useDocumentPortal?: (() => DocumentPortalComponent) | undefined
}) {
  const snapshot = state.snapshot
  if (state.workspace === null) return <div className="gw-body gw-empty">{t('noWorkspace')}</div>
  if (snapshot === null) {
    return (
      <div className="gw-body gw-empty">
        {state.snapshotError !== null
          ? (
            <div className="gw-errorState">
              <p>{state.snapshotError}</p>
              <button type="button" className="gw-smallButton" onClick={() => { void controller.refresh() }}>
                {t('retry')}
              </button>
            </div>
          )
          : state.snapshotLoading ? t('loading') : t('loadFailed')}
      </div>
    )
  }
  if (snapshot.state !== 'ok') {
    return (
      <div className="gw-body gw-empty">
        <div className="gw-errorState">
          <p>{stateMessage(snapshot, t)}</p>
          <button type="button" className="gw-smallButton" onClick={() => { void controller.refresh() }}>
            {t('retry')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <>
      <Tabs state={state} controller={controller} t={t} />
      {state.actionError !== null && (
        <div className="gw-alert" role="alert">
          <span>{state.actionError}</span>
          <button type="button" className="gw-alertClose" aria-label={t('close')} onClick={() => controller.dismissActionError()}>
            ×
          </button>
        </div>
      )}
      {state.snapshotError !== null && <div className="gw-alert" role="alert">{state.snapshotError}</div>}
      {snapshot.merge.inProgress && (
        <div className="gw-mergeBanner">
          <span>{t('mergeInProgress')}</span>
          <button type="button" className="gw-smallButton" disabled={state.busy !== null} onClick={() => { void controller.abortMerge() }}>
            {t('abortMerge')}
          </button>
        </div>
      )}
      <span className="gw-srOnly" role="status" aria-live="polite">{state.busy !== null ? t('busy') : ''}</span>
      <div className="gw-body">
        {state.preferences.tab === 'changes' && (
          <ChangesView snapshot={snapshot} controller={controller} busy={state.busy} t={t} />
        )}
        {state.preferences.tab === 'branches' && (
          <BranchesView snapshot={snapshot} controller={controller} busy={state.busy} t={t} />
        )}
        {state.preferences.tab === 'graph' && (
          <GraphView
            graph={state.graph}
            loading={state.graphLoading}
            error={state.graphError}
            controller={controller}
            t={t}
            useDocumentPortal={useDocumentPortal}
          />
        )}
      </div>
    </>
  )
}

export function GitDock({ wide, controller, toggleSidebar, t, useDocumentPortal }: GitDockProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const [resizing, setResizing] = useState(false)
  const dockRef = useRef<HTMLElement | null>(null)
  const preferences = state.preferences
  const collapsed = preferences.collapsed
  const label = branchLabel(state, t)
  const DocumentPortal = useDocumentPortal?.()
  const diffOpen = state.diff !== null

  useEffect(() => {
    if (!diffOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') controller.closeDiff()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [diffOpen, controller])

  useEffect(() => {
    if (!wide || collapsed || state.workspace === null) return
    const refresh = (): void => {
      if (document.visibilityState === 'visible') void controller.refreshSnapshot()
    }
    const timer = window.setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [wide, collapsed, state.workspace, controller])

  if (!wide) {
    return (
      <>
        <style>{cssText}</style>
        <button
          type="button"
          className="gw-rail"
          data-git-workflow="true"
          data-wide="false"
          aria-label={t('railLabel')}
          title={label}
          onClick={() => toggleSidebar()}
        >
          <BranchIcon />
          {state.snapshot?.state === 'ok' && (state.snapshot.changes.length > 0 || state.snapshot.head?.detached === true)
            ? <span className="gw-railDot" aria-hidden="true" />
            : null}
        </button>
      </>
    )
  }

  const maxHeight = viewportMaxHeight()
  const style = { '--gw-height': `${preferences.height}px` } as CSSProperties
  const resizeStart = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    const startY = event.clientY
    const startHeight = Math.min(preferences.height, maxHeight)
    const dock = dockRef.current
    setResizing(true)
    let latest = startHeight
    let frame: number | undefined
    if (dock !== null) {
      dock.style.transition = 'none'
      dock.style.setProperty('--gw-height', `${startHeight}px`)
    }
    const applyFrame = (): void => {
      frame = undefined
      if (dock !== null) dock.style.setProperty('--gw-height', `${latest}px`)
    }
    const move = (moveEvent: PointerEvent): void => {
      latest = Math.min(maxHeight, Math.max(MIN_DOCK_HEIGHT, startHeight + (startY - moveEvent.clientY)))
      if (frame === undefined) frame = window.requestAnimationFrame(applyFrame)
    }
    const end = (): void => {
      if (frame !== undefined) window.cancelAnimationFrame(frame)
      setResizing(false)
      if (dock !== null) {
        dock.style.removeProperty('transition')
        dock.style.setProperty('--gw-height', `${latest}px`)
      }
      controller.setHeight(latest)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  const resizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    if (event.key === 'Home') controller.setHeight(MIN_DOCK_HEIGHT)
    else if (event.key === 'End') controller.setHeight(maxHeight)
    else controller.setHeight(preferences.height + (event.key === 'ArrowUp' ? 16 : -16))
  }

  const toggleCollapsed = (): void => {
    controller.setCollapsed(!collapsed)
    if (collapsed) void controller.refreshSnapshot()
  }

  return (
    <>
      <style>{cssText}</style>
      <section
        ref={dockRef}
        className={`gw-dock${collapsed ? ' gw-collapsed' : ''}${resizing ? ' gw-resizing' : ''}`}
        data-git-workflow="true"
        data-wide="true"
        aria-label={t('title')}
        aria-busy={state.snapshotLoading || state.busy !== null}
        style={style}
      >
        {!collapsed && (
          <div
            className="gw-resizer"
            role="separator"
            aria-orientation="horizontal"
            aria-label={t('resize')}
            aria-valuemin={MIN_DOCK_HEIGHT}
            aria-valuemax={maxHeight}
            aria-valuenow={Math.min(preferences.height, maxHeight)}
            tabIndex={0}
            onPointerDown={resizeStart}
            onKeyDown={resizeKeyDown}
          />
        )}
        <header className="gw-header">
          <button
            type="button"
            className="gw-headerMain"
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('expand') : t('collapse')}
            onClick={toggleCollapsed}
          >
            <BranchIcon className="gw-headerIcon" />
            <span className="gw-headerBranch" title={label}>{label}</span>
            <HeaderStatus state={state} t={t} />
            <ChevronIcon className="gw-chevron" open={!collapsed} />
          </button>
          {!collapsed && (
            <button
              type="button"
              className="gw-iconButton gw-refresh"
              aria-label={t('refresh')}
              title={t('refresh')}
              disabled={state.snapshotLoading || state.workspace === null}
              data-spinning={state.snapshotLoading || state.busy !== null ? 'true' : undefined}
              onClick={() => { void controller.refresh() }}
            >
              <RefreshIcon />
            </button>
          )}
        </header>
        {!collapsed && (
          <ExpandedBody state={state} controller={controller} t={t} useDocumentPortal={useDocumentPortal} />
        )}
      </section>
      {state.diff !== null && (
        DocumentPortal !== undefined
          ? (
            <DocumentPortal>
              <DiffDialog
                request={state.diff.request}
                loading={state.diff.loading}
                value={state.diff.value}
                error={state.diff.error}
                onClose={() => controller.closeDiff()}
                t={t}
              />
            </DocumentPortal>
          )
          : (
            <DiffDialog
              request={state.diff.request}
              loading={state.diff.loading}
              value={state.diff.value}
              error={state.diff.error}
              onClose={() => controller.closeDiff()}
              t={t}
            />
          )
      )}
    </>
  )
}
