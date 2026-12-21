import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { IdeEditorExtensionContext } from '../../../ide/src/client/editor-extension-api.ts'

function isDelimiterRow(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell))
}

function splitTableRow(line: string): string[] {
  let value = line.trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split(/(?<!\\)\|/).map(cell => cell.trim())
}

export function formatMarkdownTable(text: string): string {
  const lines = text.split('\n')
  const result = [...lines]
  let index = 0
  while (index < lines.length) {
    if (!lines[index]!.includes('|')) {
      index += 1
      continue
    }
    const start = index
    while (index < lines.length && lines[index]!.includes('|')) index += 1
    if (index - start < 2) continue
    const rows = result.slice(start, index).map(splitTableRow)
    if (!isDelimiterRow(rows[1] ?? [])) continue
    const columns = Math.max(...rows.map(row => row.length))
    const widths = Array.from({ length: columns }, (_, column) => Math.max(3, ...rows.map(row => row[column]?.length ?? 0)))
    const aligned = rows.map((row, rowIndex) => {
      const cells = Array.from({ length: columns }, (_, column) => {
        const value = row[column] ?? ''
        if (rowIndex === 1) {
          const left = value.startsWith(':')
          const right = value.endsWith(':')
          const dashes = '-'.repeat(Math.max(3, widths[column]! - (left ? 1 : 0) - (right ? 1 : 0)))
          return `${left ? ':' : ''}${dashes}${right ? ':' : ''}`
        }
        if ((row[1] ?? '').endsWith(':') && !(row[1] ?? '').startsWith(':')) return value.padStart(widths[column]!)
        if ((row[1] ?? '').startsWith(':') && !(row[1] ?? '').endsWith(':')) return value.padEnd(widths[column]!)
        if (rowIndex <= 1) return value.padEnd(widths[column]!)
        return ((row[1] ?? '').endsWith(':') && !(row[1] ?? '').startsWith(':'))
          ? value.padStart(widths[column]!)
          : value.padEnd(widths[column]!)
      })
      return `| ${cells.join(' | ')} |`
    })
    result.splice(start, aligned.length, ...aligned)
    index = start + aligned.length
  }
  return result.join('\n')
}

function headingSlug(value: string): string {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-') || 'section'
}

export function upsertTableOfContents(text: string, maxDepth = 3): string {
  const withoutToc = text.replace(/<!-- TOC -->[\s\S]*?<!-- \/TOC -->\n*/i, '')
  const lines = withoutToc.split('\n')
  const entries: { level: number; title: string; slug: string }[] = []
  const duplicates = new Map<string, number>()
  let fence = false
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    if (fence) continue
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (match === null) continue
    const level = match[1]!.length
    if (level > maxDepth) continue
    const title = match[2]!.replace(/[*_`~[\]]/g, '').trim()
    const base = headingSlug(title)
    const count = duplicates.get(base) ?? 0
    duplicates.set(base, count + 1)
    entries.push({ level, title, slug: count === 0 ? base : `${base}-${count}` })
  }
  if (entries.length === 0) return text
  const top = Math.min(...entries.map(entry => entry.level))
  const toc = entries.map(entry => `${'  '.repeat(entry.level - top)}- [${entry.title}](#${entry.slug})`).join('\n')
  return `<!-- TOC -->\n${toc}\n<!-- /TOC -->\n\n${withoutToc}`
}

function replaceSelection(view: EditorView, before: string, after: string, placeholder: string): boolean {
  const selection = view.state.selection.main
  const selected = view.state.sliceDoc(selection.from, selection.to)
  if (selection.empty) {
    const text = `${before}${placeholder}${after}`
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: text },
      selection: { anchor: selection.from + before.length, head: selection.from + before.length + placeholder.length },
    })
    return true
  }
  if (selected.startsWith(before) && selected.endsWith(after)) {
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: selected.slice(before.length, -after.length) },
      selection: { anchor: selection.from, head: selection.from + selected.length - before.length - after.length },
    })
  } else {
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: `${before}${selected}${after}` },
      selection: { anchor: selection.from + before.length, head: selection.to + before.length },
    })
  }
  return true
}

function insertMarkdownListContinuation(view: EditorView): boolean {
  const selection = view.state.selection.main
  if (!selection.empty) return false
  const line = view.state.doc.lineAt(selection.head)
  const beforeCursor = line.text.slice(0, selection.head - line.from)
  const match = /^(\s*)([-+*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?/.exec(beforeCursor)
  if (match === null) return false
  const indent = match[1]!
  const marker = match[2]!
  const task = match[3]
  const content = beforeCursor.slice(match[0].length).trim()
  if (content === '') {
    view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: { anchor: line.from } })
    return true
  }
  const nextMarker = /\d/.test(marker) ? `${Number.parseInt(marker, 10) + 1}${marker.endsWith(')') ? ')' : '.'}` : marker
  const prefix = `${indent}${nextMarker} ${task === undefined ? '' : `[ ] `}`
  view.dispatch({
    changes: { from: selection.head, to: selection.head, insert: `\n${prefix}` },
    selection: { anchor: selection.head + 1 + prefix.length },
  })
  return true
}

export function markdownEditingExtensions(context: IdeEditorExtensionContext): Extension {
  return context.codemirror.Prec.high(context.codemirror.keymap.of([
    { key: 'Enter', run: insertMarkdownListContinuation },
    { key: 'Mod-b', run: view => replaceSelection(view, '**', '**', 'bold text') },
    { key: 'Mod-i', run: view => replaceSelection(view, '*', '*', 'italic text') },
  ]))
}
