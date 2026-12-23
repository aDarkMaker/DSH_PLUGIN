import type { DefinitionPointer } from './definition-types.ts'
import { isEscaped, isIdentifierPart, isIdentifierStart } from './definition-text.ts'

export interface ModuleBinding {
  readonly source: string
  readonly importedName: string | null
  readonly kind: 'named' | 'default' | 'namespace'
}

export interface ModuleLink {
  readonly source: string
  readonly names: readonly { readonly imported: string; readonly local: string }[]
  readonly star: boolean
  readonly namespace: string | null
}


const NON_NAVIGABLE_WORDS = new Set([
  'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else',
  'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
  'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while',
  'with', 'yield',
])


interface LiteralAt {
  readonly value: string
  readonly from: number
  readonly to: number
}

function stringLiteralAt(text: string, position: number): LiteralAt | null {
  const lineStart = text.lastIndexOf('\n', Math.max(0, position - 1)) + 1
  const nextBreak = text.indexOf('\n', position)
  const lineEnd = nextBreak < 0 ? text.length : nextBreak
  let quote: string | null = null
  let start = -1
  for (let cursor = lineStart; cursor < lineEnd; cursor += 1) {
    const char = text[cursor] ?? ''
    if (quote === null) {
      if ((char === '"' || char === "'" || char === '`') && !isEscaped(text, cursor)) {
        quote = char
        start = cursor
      }
      continue
    }
    if (char !== quote || isEscaped(text, cursor)) continue
    if (position >= start && position <= cursor) return { value: text.slice(start + 1, cursor), from: start, to: cursor + 1 }
    quote = null
    start = -1
  }
  return null
}

function wordRangeAt(text: string, position: number): { readonly start: number; readonly end: number; readonly name: string } | null {
  if (position < 0 || position > text.length) return null
  let cursor = Math.min(position, text.length - 1)
  if (!isIdentifierPart(text[cursor] ?? '') && cursor > 0 && isIdentifierPart(text[cursor - 1] ?? '')) cursor -= 1
  if (!isIdentifierPart(text[cursor] ?? '')) return null
  let start = cursor
  while (start > 0 && isIdentifierPart(text[start - 1] ?? '')) start -= 1
  let end = cursor + 1
  while (end < text.length && isIdentifierPart(text[end] ?? '')) end += 1
  if (!isIdentifierStart(text[start] ?? '')) return null
  return { start, end, name: text.slice(start, end) }
}

export function definitionPointerAt(text: string, position: number): DefinitionPointer | null {
  const literal = stringLiteralAt(text, position)
  if (literal !== null) return literal.value === '' ? null : { kind: 'path', specifier: literal.value, from: literal.from, to: literal.to }
  const word = wordRangeAt(text, position)
  if (word === null) return null
  let cursor = word.start - 1
  while (cursor >= 0 && /\s/.test(text[cursor] ?? '')) cursor -= 1
  let qualifier: string | null = null
  if (text[cursor] === '.') {
    cursor -= 1
    if (text[cursor] === '?') cursor -= 1
    while (cursor >= 0 && /\s/.test(text[cursor] ?? '')) cursor -= 1
    if (cursor >= 0 && isIdentifierPart(text[cursor] ?? '')) {
      let start = cursor
      while (start > 0 && isIdentifierPart(text[start - 1] ?? '')) start -= 1
      qualifier = text.slice(start, cursor + 1)
    }
  }
  if (NON_NAVIGABLE_WORDS.has(word.name)) return null
  return { kind: 'identifier', name: word.name, qualifier, from: word.start, to: word.end }
}

function parseNamedList(clause: string): { readonly imported: string; readonly local: string }[] {
  const brace = /\{([\s\S]*?)\}/.exec(clause)
  if (brace === null) return []
  const names: { readonly imported: string; readonly local: string }[] = []
  for (let item of (brace[1] ?? '').split(',')) {
    item = item.trim().replace(/^type\s+/, '')
    if (item === '') continue
    const parts = item.split(/\s+as\s+/)
    let imported = parts[0]?.trim() ?? ''
    let local = parts[1]?.trim() ?? imported
    if (parts.length === 1 && item.includes(':')) {
      const colon = item.indexOf(':')
      imported = item.slice(0, colon).trim()
      local = item.slice(colon + 1).trim()
    }
    if (/^[A-Za-z_$][\w$]*$/.test(imported) && /^[A-Za-z_$][\w$]*$/.test(local)) {
      names.push({ imported, local })
    }
  }
  return names
}

export function importBindings(text: string): Map<string, ModuleBinding> {
  const result = new Map<string, ModuleBinding>()
  const pattern = /^[ \t]*import\s+(?:type\s+)?([^;'"`]*?)\s+from\s*['"]([^'"]+)['"]/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const clause = match[1] ?? ''
    const source = match[2] ?? ''
    if (source === '') continue
    for (let item of clause.split(',', 1)) {
      item = item.trim()
      if (/^[A-Za-z_$][\w$]*$/.test(item)) result.set(item, { source, importedName: null, kind: 'default' })
    }
    const named = parseNamedList(clause)
    for (const item of named) {
      result.set(item.local, item.imported === 'default'
        ? { source, importedName: null, kind: 'default' }
        : { source, importedName: item.imported, kind: 'named' })
    }
    const star = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause)
    if (star?.[1] !== undefined) result.set(star[1], { source, importedName: null, kind: 'namespace' })
  }
  const requirePattern = /^[ \t]*(?:const|let|var)\s+([^;=]+?)\s*=\s*require\s*\(\s*['"]([^'"]+)['"]\s*\)/gm
  while ((match = requirePattern.exec(text)) !== null) {
    const patternText = match[1]?.trim() ?? ''
    const source = match[2] ?? ''
    if (source === '') continue
    if (/^[A-Za-z_$][\w$]*$/.test(patternText)) {
      result.set(patternText, { source, importedName: null, kind: 'namespace' })
      continue
    }
    const names = parseNamedList(patternText)
    for (const item of names) {
      result.set(item.local, { source, importedName: item.imported, kind: 'named' })
    }
  }
  return result
}

export function exportLinks(text: string): readonly ModuleLink[] {
  const links: ModuleLink[] = []
  const pattern = /^[ \t]*export\s+(?:type\s+)?([^;'"`]*?)\s+from\s*['"]([^'"]+)['"]/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const clause = match[1] ?? ''
    const source = match[2] ?? ''
    const names = parseNamedList(clause)
    const star = /^\s*\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause)
    links.push({
      source,
      names,
      star: /^\s*\*\s*(?:$|from)/.test(clause) || /^\s*\*\s*$/.test(clause),
      namespace: star?.[1] ?? null,
    })
  }
  return links
}

export function localExportAliases(text: string): Map<string, string> {
  const result = new Map<string, string>()
  const pattern = /^[ \t]*export\s+(?:type\s+)?\{([\s\S]*?)\}\s*(?:;|$)/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    for (const item of parseNamedList(`{${match[1] ?? ''}}`)) result.set(item.local, item.imported)
  }
  return result
}
