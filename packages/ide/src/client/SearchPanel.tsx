import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { IdeSearchMatch, IdeSearchResult } from '../types.ts'
import type { CodeIdeRemote } from './api.ts'
import { FileIcon } from './FileIcon.tsx'

const basename = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

function Highlighted({ text, ranges }: {
  readonly text: string
  readonly ranges: IdeSearchMatch['ranges']
}): ReactElement {
  const parts: ReactElement[] = []
  let cursor = 0
  ranges.forEach((range, index) => {
    if (range.start < cursor) return
    if (range.start > cursor) parts.push(<span key={`text-${index}`}>{text.slice(cursor, range.start)}</span>)
    parts.push(<mark key={`mark-${index}`}>{text.slice(range.start, range.end)}</mark>)
    cursor = range.end
  })
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>)
  return <>{parts}</>
}

export function SearchPanel({ api, sessionId, t, focusSignal, onBack, onOpenMatch }: {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly t: (key: string) => string
  readonly focusSignal: number
  readonly onBack: () => void
  readonly onOpenMatch: (match: IdeSearchMatch) => void
}): ReactElement {
  const [query, setQuery] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [regex, setRegex] = useState(false)
  const [result, setResult] = useState<IdeSearchResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    input.current?.focus()
  }, [focusSignal])

  useEffect(() => {
    if (query.trim() === '') {
      setResult(null)
      setError(null)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      void api.search(sessionId, { query, caseSensitive, wholeWord, regex, limit: 200 }, controller.signal).then(response => {
        if (controller.signal.aborted) return
        setLoading(false)
        if (!response.ok) {
          setResult(null)
          setError(response.error.message)
          return
        }
        setResult(response.value)
      }).catch(() => {
        if (controller.signal.aborted) return
        setLoading(false)
        setError(t('searchFailed'))
      })
    }, 180)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [api, caseSensitive, query, regex, sessionId, t, wholeWord])

  const groups = useMemo(() => {
    if (result === null) return []
    const grouped = new Map<string, IdeSearchMatch[]>()
    for (const match of result.matches) {
      const existing = grouped.get(match.path)
      if (existing === undefined) grouped.set(match.path, [match])
      else existing.push(match)
    }
    return [...grouped]
  }, [result])

  return (
    <div className="gps-ide-searchPanel">
      <div className="gps-ide-searchHeader">
        <button
          type="button"
          className="gps-ide-explorerAction"
          aria-label={t('files')}
          title={t('files')}
          onClick={onBack}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M9.6 3.4 5 8l4.6 4.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="gps-ide-explorerTitle">{t('search')}</span>
      </div>
      <div className="gps-ide-searchBox">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="4.25" stroke="currentColor" strokeWidth="1.4" />
          <path d="m10.2 10.2 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <input
          ref={input}
          className="gps-ide-searchInput"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
        />
      </div>
      <div className="gps-ide-searchOptions">
        <button
          type="button"
          className={`gps-ide-searchOption${caseSensitive ? ' is-active' : ''}`}
          aria-pressed={caseSensitive}
          title={t('matchCase')}
          onClick={() => setCaseSensitive(value => !value)}
        >Aa</button>
        <button
          type="button"
          className={`gps-ide-searchOption${wholeWord ? ' is-active' : ''}`}
          aria-pressed={wholeWord}
          title={t('matchWholeWord')}
          onClick={() => setWholeWord(value => !value)}
        >ab</button>
        <button
          type="button"
          className={`gps-ide-searchOption${regex ? ' is-active' : ''}`}
          aria-pressed={regex}
          title={t('useRegex')}
          onClick={() => setRegex(value => !value)}
        >.*</button>
        <span className="gps-ide-searchCount">
          {loading ? t('searching') : result === null ? '' : `${result.matches.length}${result.truncated ? '+' : ''}`}
        </span>
      </div>
      {error !== null && <div className="gps-ide-searchMessage is-error" role="alert">{error}</div>}
      {error === null && query.trim() === '' && <div className="gps-ide-searchMessage">{t('searchHint')}</div>}
      {error === null && result !== null && result.matches.length === 0 && !loading && (
        <div className="gps-ide-searchMessage">{t('searchNoResults')}</div>
      )}
      {error === null && result !== null && result.matches.length > 0 && (
        <div className="gps-ide-searchResults">
          {groups.map(([path, matches]) => (
            <section key={path} className="gps-ide-searchGroup">
              <div className="gps-ide-searchFile" title={path}>
                <FileIcon name={basename(path)} size={13} />
                <span className="gps-ide-searchFileName">{basename(path)}</span>
                <span className="gps-ide-searchFilePath">{path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.'}</span>
              </div>
              {matches.map(match => (
                <button
                  key={`${match.line}:${match.column}`}
                  type="button"
                  className="gps-ide-searchMatch"
                  title={`${path}:${match.line}:${match.column}`}
                  onClick={() => onOpenMatch(match)}
                >
                  <span className="gps-ide-searchLine">{match.line}</span>
                  <span className="gps-ide-searchPreview"><Highlighted text={match.preview} ranges={match.ranges} /></span>
                </button>
              ))}
            </section>
          ))}
          {result.truncated && <div className="gps-ide-searchTruncated">{t('searchTruncated')}</div>}
        </div>
      )}
    </div>
  )
}
