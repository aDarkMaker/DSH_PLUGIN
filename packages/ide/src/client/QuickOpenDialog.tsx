import { type KeyboardEvent as ReactKeyboardEvent, type ReactElement } from 'react'
import { FileIcon } from './FileIcon.tsx'
import { basename, type QuickOpenState, type Translate } from './ide-page-model.ts'
import { fuzzyRanges } from './file-search.ts'

interface QuickOpenDialogProps {
  readonly quick: QuickOpenState
  readonly results: readonly string[]
  readonly t: Translate
  readonly onClose: () => void
  readonly onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void
  readonly onQueryChange: (query: string) => void
  readonly onSelectIndex: (index: number) => void
  readonly onSelect: (path: string) => void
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

export function QuickOpenDialog({
  quick, results, t, onClose, onKeyDown, onQueryChange, onSelectIndex, onSelect,
}: QuickOpenDialogProps): ReactElement {
  return (
    <div
      className="gps-ide-quickBackdrop"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="gps-ide-quick" role="dialog" aria-modal="true" aria-label={t('quickOpen')} onKeyDown={onKeyDown}>
        <div className="gps-ide-quickTop">
          <span className="gps-ide-quickMark">⌕</span>
          <input
            className="gps-ide-quickInput"
            autoFocus
            value={quick.query}
            placeholder={t('quickOpenPlaceholder')}
            onChange={event => onQueryChange(event.target.value)}
            aria-label={t('quickOpenPlaceholder')}
          />
        </div>
        {quick.status === 'loading' && <div className="gps-ide-quickMessage">{t('loading')}</div>}
        {quick.status === 'error' && <div className="gps-ide-quickMessage">{t('quickOpenFailed')}: {quick.message}</div>}
        {quick.status === 'ready' && results.length === 0 && (
          <div className="gps-ide-quickMessage">{t('quickOpenEmpty')}</div>
        )}
        {quick.status === 'ready' && results.length > 0 && (
          <div className="gps-ide-quickResults" role="listbox">
            {results.map((path, index) => (
              <button
                key={path}
                role="option"
                aria-selected={index === quick.index}
                title={path}
                className={`gps-ide-quickResult${index === quick.index ? ' is-selected' : ''}`}
                onMouseEnter={() => onSelectIndex(index)}
                onClick={() => onSelect(path)}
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
  )
}
