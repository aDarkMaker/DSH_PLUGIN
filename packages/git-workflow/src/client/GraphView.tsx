import { useEffect, useMemo, useState, type FC, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { GitGraphPage } from '../types.ts'
import type { GitWorkflowController } from './controller.ts'
import { layoutGraph } from './graph-layout.ts'
import type { GitWorkflowKey } from './locales.ts'

type Translate = (key: GitWorkflowKey) => string
type DocumentPortalComponent = FC<{ readonly children?: ReactNode }>

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { month: '2-digit', day: '2-digit' }).format(date)
}

function refClass(decoration: string): string {
  if (decoration.startsWith('HEAD')) return ' gw-refHead'
  if (decoration.startsWith('tag:')) return ' gw-refTag'
  return ''
}

interface RefDialogState {
  readonly decorations: readonly string[]
  readonly shortHash: string
}

interface RefDialogProps {
  readonly state: RefDialogState
  readonly onClose: () => void
  readonly t: Translate
}

function RefDialog({ state, onClose, t }: RefDialogProps) {
  const onBackdrop = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) onClose()
  }
  return (
    <div className="gw-refBackdrop" onMouseDown={onBackdrop}>
      <section className="gw-refPanel" role="dialog" aria-modal="true" aria-label={`${t('gitRefs')} ${state.shortHash}`}>
        <header className="gw-refPanelHeader">
          <span className="gw-refPanelTitle">{`${t('gitRefs')} · ${state.shortHash}`}</span>
          <button type="button" className="gw-iconButton" aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </header>
        <div className="gw-refPanelList">
          {state.decorations.map(decoration => (
            <span key={decoration} className={`gw-ref${refClass(decoration)}`} title={decoration}>
              {decoration}
            </span>
          ))}
        </div>
      </section>
    </div>
  )
}

export interface GraphViewProps {
  readonly graph: GitGraphPage | null
  readonly loading: boolean
  readonly error: string | null
  readonly controller: GitWorkflowController
  readonly t: Translate
  readonly useDocumentPortal?: (() => DocumentPortalComponent) | undefined
}

export function GraphView({ graph, loading, error, controller, t, useDocumentPortal }: GraphViewProps) {
  const [refDialog, setRefDialog] = useState<RefDialogState | null>(null)
  const DocumentPortal = useDocumentPortal?.()
  useEffect(() => {
    if (graph === null && !loading && error === null) void controller.loadGraph(true)
  }, [graph, loading, error, controller])
  useEffect(() => {
    setRefDialog(null)
  }, [graph?.commits])
  useEffect(() => {
    if (refDialog === null) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setRefDialog(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [refDialog])

  const layout = useMemo(() => layoutGraph(graph?.commits ?? []), [graph?.commits])

  if (error !== null) {
    return (
      <div className="gw-tabBody gw-errorState">
        <p>{error}</p>
        <button type="button" className="gw-smallButton" onClick={() => { void controller.loadGraph(true) }}>
          {t('retry')}
        </button>
      </div>
    )
  }
  if (graph === null) {
    return <div className="gw-tabBody gw-empty">{loading ? t('loadingGraph') : t('loadFailed')}</div>
  }
  if (graph.state !== 'ok') {
    return <div className="gw-tabBody gw-empty">{graph.error?.message ?? t('loadFailed')}</div>
  }
  if (graph.commits.length === 0) {
    return <div className="gw-tabBody gw-empty">{t('graphEmpty')}</div>
  }

  const dialog = refDialog === null
    ? null
    : <RefDialog state={refDialog} onClose={() => setRefDialog(null)} t={t} />

  return (
    <>
      <div className="gw-tabBody gw-graph">
        <ol className="gw-commitList">
          {layout.rows.map((row, index) => {
            const { commit, lane, edges } = row
            const x = 8 + lane * 11
            const shown = commit.decorations.slice(0, 1)
            const hidden = commit.decorations.length - shown.length
            return (
              <li key={commit.hash} className="gw-commitRow">
                <svg
                  className="gw-graphSvg"
                  width={layout.width}
                  height="42"
                  viewBox={`0 0 ${layout.width} 42`}
                  aria-hidden="true"
                  focusable="false"
                >
                  {edges.map((edge, edgeIndex) => (
                    <path
                      key={`${index}:${edgeIndex}`}
                      d={edge.path}
                      fill="none"
                      stroke={`var(--gw-lane-${edge.color})`}
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  ))}
                  <circle
                    cx={x}
                    cy="21"
                    r="3.4"
                    fill={`var(--gw-lane-${lane % 5})`}
                    stroke="var(--gw-graph-bg)"
                    strokeWidth="1.7"
                  />
                </svg>
                <div className="gw-commitMain">
                  <div className="gw-commitHeader">
                    {shown.map(decoration => (
                      <span
                        key={decoration}
                        className={`gw-ref${refClass(decoration)}`}
                        title={decoration}
                      >
                        {decoration}
                      </span>
                    ))}
                    {hidden > 0 && (
                      <button
                        type="button"
                        className="gw-refMore"
                        aria-label={`${t('moreRefs')} · ${commit.shortHash}`}
                        title={t('moreRefs')}
                        onClick={() => setRefDialog({ decorations: commit.decorations, shortHash: commit.shortHash })}
                      >
                        {`+${hidden}`}
                      </button>
                    )}
                    <span className="gw-commitHash" title={commit.hash}>{commit.shortHash}</span>
                    <span className="gw-commitAuthor" title={commit.authorEmail}>{commit.author}</span>
                    <span className="gw-commitDate">{formatDate(commit.authoredAt)}</span>
                  </div>
                  <div className="gw-commitSubject" title={commit.subject}>{commit.subject}</div>
                </div>
              </li>
            )
          })}
        </ol>
        {graph.hasMore && (
          <button
            type="button"
            className="gw-smallButton gw-loadMore"
            disabled={loading}
            onClick={() => { void controller.loadMoreGraph() }}
          >
            {loading ? t('loadingGraph') : t('loadMore')}
          </button>
        )}
      </div>
      {dialog !== null && (DocumentPortal !== undefined ? <DocumentPortal>{dialog}</DocumentPortal> : dialog)}
    </>
  )
}
