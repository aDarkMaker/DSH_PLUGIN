import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import type { GitDiff, GitDiffRequest } from '../types.ts'
import { parseDiffLines } from './diff-lines.ts'
import type { GitWorkflowKey } from './locales.ts'

type Translate = (key: GitWorkflowKey) => string

const MODE_LABEL: Record<GitDiffRequest['mode'], GitWorkflowKey> = {
  staged: 'diffStaged',
  unstaged: 'diffUnstaged',
  untracked: 'diffUntracked',
}

export interface DiffDialogProps {
  readonly request: GitDiffRequest
  readonly loading: boolean
  readonly value: GitDiff | null
  readonly error: string | null
  readonly onClose: () => void
  readonly t: Translate
}

export function DiffDialog({ request, loading, value, error, onClose, t }: DiffDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { closeRef.current?.focus() }, [])
  const lines = useMemo(() => value?.state === 'ok' ? parseDiffLines(value.text) : [], [value])
  const onBackdrop = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) onClose()
  }
  return (
    <div className="gw-dialogBackdrop" onMouseDown={onBackdrop}>
      <section className="gw-dialog" role="dialog" aria-modal="true" aria-label={`${t('openDiff')} ${request.path}`}>
        <header className="gw-dialogHeader">
          <div className="gw-dialogTitle">
            <span className="gw-dialogPath" title={request.path}>{request.path}</span>
            <span className="gw-dialogMode">{t(MODE_LABEL[request.mode])}</span>
            {value?.state === 'ok' && (
              <span className="gw-dialogStats">
                <span className="gw-addStat">{`+${value.additions}`}</span>
                <span className="gw-delStat">{`−${value.deletions}`}</span>
              </span>
            )}
          </div>
          <button ref={closeRef} type="button" className="gw-iconButton" aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </header>
        <div className="gw-dialogBody">
          {loading && <p className="gw-dialogMessage">{t('loading')}</p>}
          {!loading && error !== null && <p className="gw-dialogMessage gw-errorText">{error}</p>}
          {!loading && error === null && value !== null && (
            <>
              {value.truncated && <p className="gw-dialogNotice">{t('diffTruncated')}</p>}
              {value.state === 'error' && <p className="gw-dialogMessage gw-errorText">{value.error?.message ?? t('loadFailed')}</p>}
              {value.state === 'binary' && <p className="gw-dialogMessage">{t('binaryDiff')}</p>}
              {value.state === 'empty' && <p className="gw-dialogMessage">{t('emptyDiff')}</p>}
              {value.state === 'ok' && (
                <div className="gw-diff" role="table" aria-label={`${t('openDiff')} ${request.path}`}>
                  {lines.map((line, index) => (
                    line.kind === 'hunk'
                      ? <div className="gw-diffHunk" role="row" key={index}>{line.text}</div>
                      : (
                        <div className={`gw-diffLine gw-diff-${line.kind}`} role="row" key={index}>
                          <span className="gw-lineNo" aria-hidden="true">{line.oldLine ?? ''}</span>
                          <span className="gw-lineNo" aria-hidden="true">{line.newLine ?? ''}</span>
                          <span className="gw-diffMark" aria-hidden="true">
                            {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                          </span>
                          <code className="gw-diffText">{line.text}</code>
                        </div>
                      )
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
