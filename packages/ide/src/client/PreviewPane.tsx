import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactElement } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { CodeIdeRemote } from './api.ts'
import { imagePreviewExtension } from './preview-extension-api.ts'
import type { IdeImagePreviewContribution } from './preview-extension-api.ts'

export type PreviewKind = 'markdown' | 'image' | 'csv'

const IMAGE_EXTENSIONS = new Set(['avif', 'bmp', 'gif', 'ico', 'jpeg', 'jpg', 'png', 'svg', 'webp'])

export function previewKindFor(path: string): PreviewKind | null {
  const lower = path.toLowerCase()
  const name = lower.slice(lower.lastIndexOf('/') + 1)
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  if (IMAGE_EXTENSIONS.has(extension)) return 'image'
  if (extension === 'md' || extension === 'markdown' || /^readme(?:\.(?:md|markdown))?$/.test(name)) return 'markdown'
  if (extension === 'csv' || extension === 'tsv') return 'csv'
  return null
}

export function defaultPreviewMode(path: string): 'source' | 'preview' {
  const kind = previewKindFor(path)
  if (kind === 'image') return 'preview'
  return kind === 'markdown' && /(^|\/)readme(?:\.(?:md|markdown))?$/i.test(path) ? 'preview' : 'source'
}

function resolveWorkspaceReference(basePath: string, href: string): { path: string; anchor: string } | null {
  const [withoutQuery] = href.split('?')
  const [rawPath = '', anchor = ''] = (withoutQuery ?? '').split('#')
  if (rawPath === '') return { path: basePath, anchor }
  let decoded: string
  try {
    decoded = decodeURIComponent(rawPath)
  } catch {
    return null
  }
  const base = decoded.startsWith('/') ? [] : basePath.split('/').slice(0, -1)
  const parts = [...base, ...decoded.replace(/^\/+/, '').split('/')]
  const resolved: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (resolved.length === 0) return null
      resolved.pop()
    } else {
      resolved.push(part)
    }
  }
  return resolved.length === 0 ? null : { path: resolved.join('/'), anchor }
}

function headingId(text: string): string {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-') || 'section'
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        cell += character
      }
    } else if (character === '"') {
      quoted = true
    } else if (character === delimiter) {
      row.push(cell)
      cell = ''
    } else if (character === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      if (rows.length >= 500) break
    } else if (character !== '\r') {
      cell += character
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

function ImagePreview({ api, sessionId, path, t }: {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly path: string
  readonly t: (key: string) => string
}): ReactElement {
  const [source, setSource] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setSource(null)
    setError(null)
    void api.asset(sessionId, path, controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setSource(`data:${result.value.mime};base64,${result.value.base64}`)
    }).catch(() => {
      if (!controller.signal.aborted) setError(t('previewFailed'))
    })
    return () => controller.abort()
  }, [api, path, sessionId, t])
  if (error !== null) return <div className="gps-ide-previewMessage is-error">{error}</div>
  if (source === null) return <div className="gps-ide-previewMessage">{t('loading')}</div>
  return (
    <div className="gps-ide-imagePreview">
      <img src={source} alt={path.slice(path.lastIndexOf('/') + 1)} />
    </div>
  )
}

export function PreviewPane({ api, sessionId, path, content, kind, t, onOpenWorkspaceFile, imagePreview }: {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly path: string
  readonly content: string
  readonly kind: PreviewKind
  readonly t: (key: string) => string
  readonly onOpenWorkspaceFile: (path: string, anchor?: string) => void
  readonly imagePreview?: IdeImagePreviewContribution | undefined
}): ReactElement {
  const deferred = useDeferredValue(content)
  const body = useRef<HTMLDivElement | null>(null)
  const html = useMemo(() => {
    if (kind !== 'markdown') return ''
    try {
      const parsed = marked.parse(deferred, { async: false, gfm: true, breaks: false }) as string
      const clean = DOMPurify.sanitize(parsed, {
        FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'],
        ADD_ATTR: ['target', 'rel'],
      })
      const template = document.createElement('template')
      template.innerHTML = clean
      const slugs = new Map<string, number>()
      for (const heading of template.content.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
        const base = headingId(heading.textContent ?? '')
        const count = slugs.get(base) ?? 0
        slugs.set(base, count + 1)
        heading.id = count === 0 ? base : `${base}-${count}`
      }
      return template.innerHTML
    } catch {
      return ''
    }
  }, [deferred, kind])

  useEffect(() => {
    const root = body.current
    if (root === null || kind !== 'markdown') return
    const controller = new AbortController()
    for (const image of root.querySelectorAll<HTMLImageElement>('img')) {
      const src = image.getAttribute('src') ?? ''
      image.referrerPolicy = 'no-referrer'
      if (/^https?:/i.test(src)) continue
      if (/^(data:|blob:)/i.test(src)) continue
      const target = resolveWorkspaceReference(path, src)
      if (target === null) {
        image.remove()
        continue
      }
      void api.asset(sessionId, target.path, controller.signal).then(result => {
        if (controller.signal.aborted) return
        if (result.ok) image.src = `data:${result.value.mime};base64,${result.value.base64}`
        else image.classList.add('is-broken')
      }).catch(() => { if (!controller.signal.aborted) image.classList.add('is-broken') })
    }
    for (const anchor of root.querySelectorAll<HTMLAnchorElement>('a')) {
      const href = anchor.getAttribute('href') ?? ''
      if (/^https?:|^mailto:/i.test(href)) {
        anchor.target = '_blank'
        anchor.rel = 'noopener noreferrer'
      }
    }
    return () => controller.abort()
  }, [api, html, kind, path, sessionId])

  const handleClick = (event: MouseEvent<HTMLDivElement>): void => {
    const target = event.target instanceof Element ? event.target.closest('a') : null
    const href = target?.getAttribute('href')
    if (href === null || href === undefined) return
    if (href.startsWith('#')) {
      event.preventDefault()
      const id = decodeURIComponent(href.slice(1))
      const root = body.current
      const heading = [...root?.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6') ?? []].find(item => item.id === id)
      heading?.scrollIntoView({ block: 'start' })
      return
    }
    if (/^https?:|^mailto:/i.test(href)) {
      event.preventDefault()
      window.open(href, '_blank', 'noopener,noreferrer')
      return
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    const resolved = resolveWorkspaceReference(path, href)
    if (resolved !== null) onOpenWorkspaceFile(resolved.path, resolved.anchor)
  }

  if (kind === 'image') {
    if (imagePreview !== undefined) {
      return (
        <>
          {imagePreview.render({
            path,
            extension: imagePreviewExtension(path),
            sessionId,
            loadAsset: signal => api.asset(sessionId, path, signal),
          })}
        </>
      )
    }
    return <ImagePreview api={api} sessionId={sessionId} path={path} t={t} />
  }
  if (kind === 'csv') {
    const delimiter = path.toLowerCase().endsWith('.tsv') ? '\t' : ','
    const rows = parseDelimited(deferred, delimiter)
    return (
      <div className="gps-ide-previewPane">
        <div className="gps-ide-previewContent gps-ide-csvPreview">
          {rows.length === 0
            ? <div className="gps-ide-previewMessage">{t('previewEmpty')}</div>
            : (
              <table>
                <tbody>
                  {rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => rowIndex === 0
                        ? <th key={cellIndex}>{cell}</th>
                        : <td key={cellIndex}>{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      </div>
    )
  }
  return (
    <div className="gps-ide-previewPane">
      {html === '' && deferred.trim() !== ''
        ? <div className="gps-ide-previewMessage is-error">{t('previewFailed')}</div>
        : (
          <div
            ref={body}
            className="gps-ide-previewContent"
            onClick={handleClick}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
    </div>
  )
}
