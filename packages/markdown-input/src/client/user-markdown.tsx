import { createElement, type ReactNode } from 'react'

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let index = 0
  let key = 0
  while (index < text.length) {
    const rest = text.slice(index)
    if (rest.startsWith('`')) {
      const end = text.indexOf('`', index + 1)
      if (end > index + 1) {
        nodes.push(<code key={`${keyPrefix}-${key++}`}>{text.slice(index + 1, end)}</code>)
        index = end + 1
        continue
      }
    }
    if (rest.startsWith('**') || rest.startsWith('__')) {
      const marker = rest.slice(0, 2)
      const end = text.indexOf(marker, index + 2)
      if (end > index + 2) {
        nodes.push(<strong key={`${keyPrefix}-${key++}`}>{inline(text.slice(index + 2, end), `${keyPrefix}-b${key}`)}</strong>)
        index = end + 2
        continue
      }
    }
    if (rest.startsWith('~~')) {
      const end = text.indexOf('~~', index + 2)
      if (end > index + 2) {
        nodes.push(<del key={`${keyPrefix}-${key++}`}>{inline(text.slice(index + 2, end), `${keyPrefix}-s${key}`)}</del>)
        index = end + 2
        continue
      }
    }
    const marker = rest[0]
    if (marker === '*' || marker === '_') {
      let end = text.indexOf(marker, index + 1)
      while (end !== -1 && text[end + 1] === marker) end = text.indexOf(marker, end + 2)
      const before = text[index - 1] ?? ''
      const after = end === -1 ? '' : text[end + 1] ?? ''
      const boundary = marker === '*' || (!/[A-Za-z0-9]/.test(before) && !/[A-Za-z0-9]/.test(after))
      const inner = end > index + 1 ? text.slice(index + 1, end) : ''
      if (end > index + 1 && boundary && !inner.includes('\n') && inner.trim() !== '') {
        nodes.push(<em key={`${keyPrefix}-${key++}`}>{inline(inner, `${keyPrefix}-i${key}`)}</em>)
        index = end + 1
        continue
      }
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest)
    if (link !== null) {
      const href = link[2] ?? ''
      const allowed = /^(https?:|mailto:)/i.test(href)
      nodes.push(allowed
        ? <a key={`${keyPrefix}-${key++}`} href={href} target="_blank" rel="noreferrer">{inline(link[1] ?? '', `${keyPrefix}-l${key}`)}</a>
        : <span key={`${keyPrefix}-${key++}`}>{link[1]}</span>)
      index += link[0].length
      continue
    }
    const next = text.slice(index + 1).search(/[`*_~\[]/)
    const end = next === -1 ? text.length : index + 1 + next
    nodes.push(text.slice(index, end))
    index = end
  }
  return nodes
}

function inlineLines(text: string, keyPrefix: string): ReactNode[] {
  return text.split('\n').flatMap((line, index) => {
    const prefix = `${keyPrefix}-${index}`
    return index === 0
      ? inline(line, prefix)
      : [<br key={`${prefix}-br`} />, ...inline(line, prefix)]
  })
}

function isBlockStart(line: string): boolean {
  return /^(#{1,6})\s+/.test(line)
    || /^```/.test(line)
    || /^\s*[-*+]\s+/.test(line)
    || /^\s*\d+[.)]\s+/.test(line)
    || /^>\s?/.test(line)
    || /^\s*(---+|\*\*\*+|___+)\s*$/.test(line)
}

export function UserMarkdown({ source }: { readonly source: string }): ReactNode {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  let blockKey = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''
    const prefix = `md-${blockKey++}`
    if (line.trim() === '') {
      index += 1
      continue
    }
    const fence = /^```(.*)$/.exec(line)
    if (fence !== null) {
      const code: string[] = []
      index += 1
      while (index < lines.length && lines[index]?.trim() !== '```') {
        code.push(lines[index] ?? '')
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(<pre key={prefix} className="fm-mdPre"><code>{code.join('\n')}</code></pre>)
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading !== null) {
      const level = Math.min(6, Math.max(3, (heading[1]?.length ?? 1) + 2))
      blocks.push(createElement(
        `h${level}`,
        { key: prefix, className: 'fm-mdHeading', 'data-level': heading[1]?.length ?? 1 },
        inline(heading[2] ?? '', prefix),
      ))
      index += 1
      continue
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (index < lines.length) {
        const item = /^\s*[-*+]\s+(.*)$/.exec(lines[index] ?? '')
        if (item === null) break
        const task = /^\[([ xX])\]\s+(.*)$/.exec(item[1] ?? '')
        items.push(
          <li key={`${prefix}-${items.length}`} className={task === null ? undefined : 'fm-mdTaskItem'}>
            {task === null
              ? inline(item[1] ?? '', `${prefix}-${items.length}`)
              : <><span className="fm-mdCheck" aria-hidden="true">{task[1]?.toLowerCase() === 'x' ? '☑' : '☐'}</span>{inline(task[2] ?? '', `${prefix}-${items.length}`)}</>}
          </li>,
        )
        index += 1
      }
      blocks.push(<ul key={prefix} className="fm-mdList">{items}</ul>)
      continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (index < lines.length) {
        const item = /^\s*\d+[.)]\s+(.*)$/.exec(lines[index] ?? '')
        if (item === null) break
        items.push(<li key={`${prefix}-${items.length}`}>{inline(item[1] ?? '', `${prefix}-${items.length}`)}</li>)
        index += 1
      }
      blocks.push(<ol key={prefix} className="fm-mdList">{items}</ol>)
      continue
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = []
      while (index < lines.length) {
        const quoted = /^>\s?(.*)$/.exec(lines[index] ?? '')
        if (quoted === null) break
        quote.push(quoted[1] ?? '')
        index += 1
      }
      blocks.push(<blockquote key={prefix} className="fm-mdQuote">{inlineLines(quote.join('\n'), prefix)}</blockquote>)
      continue
    }
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push(<hr key={prefix} className="fm-mdRule" />)
      index += 1
      continue
    }
    const paragraph: string[] = [line]
    index += 1
    while (index < lines.length && lines[index]?.trim() !== '' && !isBlockStart(lines[index] ?? '')) {
      paragraph.push(lines[index] ?? '')
      index += 1
    }
    blocks.push(<p key={prefix} className="fm-mdParagraph">{inlineLines(paragraph.join('\n'), prefix)}</p>)
  }
  return <div className="fm-userMarkdown">{blocks}</div>
}

export interface UserMarkdownTextProps {
  readonly node?: { readonly data?: { readonly text?: unknown; readonly display?: unknown } }
  readonly interactive?: boolean
}

export function UserMarkdownText({ node, interactive = false }: UserMarkdownTextProps): ReactNode {
  const data = node?.data ?? {}
  const text = typeof data.display === 'string' ? data.display : typeof data.text === 'string' ? data.text : ''
  if (text === '') return null
  if (!interactive) return <span>{text}</span>
  return <UserMarkdown source={text} />
}
