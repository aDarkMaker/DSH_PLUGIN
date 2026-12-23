import { fileLanguageKey } from './language.ts'

export interface DefinitionTarget {
  readonly path: string
  readonly line: number
  readonly column: number
}

export interface DefinitionSearchMatch {
  readonly path: string
  readonly line: number
  readonly column: number
  readonly preview: string
}

export interface DefinitionFiles {
  listPaths(): Promise<readonly string[]>
  readText(path: string): Promise<string | null>
  searchSymbol?(name: string): Promise<readonly DefinitionSearchMatch[]>
}

export interface DefinitionSource {
  readonly path: string
  readonly text: string
  readonly position: number
}

export interface DefinitionHoverInfo {
  readonly target: DefinitionTarget
  readonly signature: string
  readonly documentation: string | null
}

export interface DefinitionCandidate {
  readonly name: string
  readonly position: number
  readonly imported: boolean
  readonly target: DefinitionTarget | null
}

export type DefinitionPointer =
  | { readonly kind: 'path'; readonly specifier: string; readonly from: number; readonly to: number }
  | { readonly kind: 'identifier'; readonly name: string; readonly qualifier: string | null; readonly from: number; readonly to: number }

export interface PathAliasRule {
  readonly pattern: string
  readonly targets: readonly string[]
}

interface ModuleBinding {
  readonly source: string
  readonly importedName: string | null
  readonly kind: 'named' | 'default' | 'namespace'
}

interface ModuleLink {
  readonly source: string
  readonly names: readonly { readonly imported: string; readonly local: string }[]
  readonly star: boolean
  readonly namespace: string | null
}

const JS_LIKE = new Set(['ts', 'tsx', 'js', 'jsx', 'mts', 'cts', 'mjs', 'cjs'])
const DECLARATION_EXTENSIONS = [
  '.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.d.ts', '.json',
  '.vue', '.svelte', '.css', '.scss', '.less', '.html', '.md',
]
const SWAP_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  '.js': ['.ts', '.tsx', '.d.ts', '.jsx'],
  '.jsx': ['.tsx', '.ts'],
  '.mjs': ['.mts', '.d.mts'],
  '.cjs': ['.cts', '.d.cts'],
}
const NON_NAVIGABLE_WORDS = new Set([
  'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else',
  'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
  'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while',
  'with', 'yield',
])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isIdentifierStart(char: string): boolean {
  return /[A-Za-z_$]/.test(char) || char.charCodeAt(0) > 127 && /\p{L}/u.test(char)
}

function isIdentifierPart(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char) || char.charCodeAt(0) > 127 && /[\p{L}\p{N}]/u.test(char)
}

function lineColumnAt(text: string, index: number): { readonly line: number; readonly column: number } {
  const before = text.slice(0, Math.max(0, index))
  const line = before.split('\n').length
  const lineStart = text.lastIndexOf('\n', Math.max(0, index - 1)) + 1
  return { line, column: index - lineStart + 1 }
}

function isEscaped(text: string, index: number): boolean {
  let slashes = 0
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) slashes += 1
  return slashes % 2 === 1
}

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

function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let cursor = 0; cursor < value.length; cursor += 1) {
    const char = value[cursor] ?? ''
    if (char === '{' || char === '[' || char === '(') depth += 1
    else if (char === '}' || char === ']' || char === ')') depth = Math.max(0, depth - 1)
    else if (char === separator && depth === 0) {
      parts.push(value.slice(start, cursor))
      start = cursor + 1
    }
  }
  parts.push(value.slice(start))
  return parts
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

function importBindings(text: string): Map<string, ModuleBinding> {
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

function exportLinks(text: string): readonly ModuleLink[] {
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

function localExportAliases(text: string): Map<string, string> {
  const result = new Map<string, string>()
  const pattern = /^[ \t]*export\s+(?:type\s+)?\{([\s\S]*?)\}\s*(?:;|$)/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    for (const item of parseNamedList(`{${match[1] ?? ''}}`)) result.set(item.local, item.imported)
  }
  return result
}

function definitionPatterns(name: string, path: string): readonly string[] {
  const escaped = escapeRegExp(name)
  const extension = fileLanguageKey(path)
  const js = [
    `\\b(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?function\\s*\\*?\\s*${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?(?:abstract\\s+)?class\\s+${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?(?:abstract\\s+)?interface\\s+${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?type\\s+${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?enum\\s+${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?(?:const|let|var)\\s+${escaped}(?![\\w$])`,
    `\\b(?:export\\s+)?(?:declare\\s+)?(?:namespace|module)\\s+${escaped}(?![\\w$])`,
  ]
  if (JS_LIKE.has(extension)) return js
  if (extension === 'py') {
    return [
      `\\b(?:async\\s+)?def\\s+${escaped}\\b`,
      `\\bclass\\s+${escaped}\\b`,
      `^[ \\t]*${escaped}\\s*=`,
    ]
  }
  if (extension === 'go') {
    return [
      `\\bfunc\\s+(?:\\([^)]*\\)\\s*)?${escaped}\\b`,
      `\\btype\\s+${escaped}\\b`,
      `\\b(?:var|const)\\s+${escaped}\\b`,
    ]
  }
  if (extension === 'rs') {
    return [
      `\\b(?:pub(?:\\([^)]*\\))?\\s+)?(?:async\\s+)?(?:unsafe\\s+)?fn\\s+${escaped}\\b`,
      `\\b(?:pub(?:\\([^)]*\\))?\\s+)?(?:struct|enum|trait|type|const|static|mod)\\s+${escaped}\\b`,
    ]
  }
  if (extension === 'rb') return [`\\bdef\\s+(?:self\\.)?${escaped}\\b`, `\\bclass\\s+${escaped}\\b`]
  if (extension === 'sh' || extension === 'bash' || extension === 'zsh') return [`^[ \\t]*${escaped}\\s*\\(\\)\\s*\\{`]
  if (['c', 'h', 'cc', 'cpp', 'cxx', 'hh', 'hpp', 'hxx', 'cs', 'java', 'kt', 'kts', 'scala', 'dart', 'swift'].includes(extension)) {
    return [
      `\\b(?:class|interface|struct|enum|record|protocol|actor|object)\\s+${escaped}\\b`,
      `\\b(?:fun|func|function)\\s+${escaped}\\b`,
      `\\b(?:const|let|var)\\s+${escaped}\\b`,
    ]
  }
  return []
}

export function findDefinitionInText(text: string, name: string, path: string): DefinitionTarget | null {
  if (!isIdentifierStart(name[0] ?? '') || !/^[A-Za-z_$][\w$]*$/.test(name)) return null
  let earliest: DefinitionTarget | null = null
  for (const pattern of definitionPatterns(name, path)) {
    const match = new RegExp(pattern, 'm').exec(text)
    if (match === null) continue
    const index = match.index + match[0].lastIndexOf(name)
    const at = lineColumnAt(text, index)
    if (earliest === null || at.line < earliest.line || at.line === earliest.line && at.column < earliest.column) {
      earliest = { path, line: at.line, column: at.column }
    }
  }
  return earliest
}

function signatureAt(lines: readonly string[], lineIndex: number): string {
  const parts: string[] = []
  let parens = 0
  for (let cursor = lineIndex; cursor < Math.min(lines.length, lineIndex + 6); cursor += 1) {
    const line = (lines[cursor] ?? '').trim()
    parts.push(line)
    for (const char of line) {
      if (char === '(') parens += 1
      if (char === ')') parens = Math.max(0, parens - 1)
    }
    if (parens === 0) break
  }
  const signature = parts.join(' ')
    .replace(/\s*\{\s*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+,/g, ',')
    .replace(/,\s*\)/g, ')')
    .trim()
  return signature.length > 240 ? `${signature.slice(0, 239)}…` : signature
}

function documentationAt(lines: readonly string[], lineIndex: number): string | null {
  const previous = lines[lineIndex - 1]?.trim() ?? ''
  if (previous.endsWith('*/')) {
    let start = lineIndex - 1
    while (start > 0 && !(lines[start] ?? '').includes('/*')) start -= 1
    if ((lines[start] ?? '').includes('/*')) {
      const body = lines.slice(start, lineIndex).join('\n')
        .replace(/^[\s/]*\*+/, '')
        .replace(/\*\//g, '')
        .split('\n')
        .map(line => line.replace(/^\s*\*\s?/, '').trim())
        .filter(Boolean)
        .join(' ')
      return body === '' ? null : body.slice(0, 600)
    }
  }
  const comments: string[] = []
  for (let cursor = lineIndex - 1; cursor >= 0; cursor -= 1) {
    const raw = (lines[cursor] ?? '').trim()
    if (!raw.startsWith('//') && !raw.startsWith('#')) break
    comments.unshift(raw.replace(/^(?:\/\/|#)\s?/, ''))
  }
  if (comments.length === 0) return null
  return comments.join(' ').slice(0, 600)
}

export function definitionHoverInfo(text: string, target: DefinitionTarget): DefinitionHoverInfo {
  return definitionHoverInfoFromLines(text.split('\n'), target)
}

export function definitionHoverInfoFromLines(lines: readonly string[], target: DefinitionTarget): DefinitionHoverInfo {
  const lineIndex = Math.max(0, Math.min(lines.length - 1, target.line - 1))
  return {
    target,
    signature: signatureAt(lines, lineIndex),
    documentation: documentationAt(lines, lineIndex),
  }
}

function declarationNamePatterns(path: string): readonly RegExp[] {
  const extension = fileLanguageKey(path)
  if (JS_LIKE.has(extension)) {
    return [
      /\b(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?interface\s+([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?type\s+([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?enum\s+([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g,
      /\b(?:export\s+)?(?:declare\s+)?(?:namespace|module)\s+([A-Za-z_$][\w$]*)/g,
    ]
  }
  if (extension === 'py') return [/\b(?:async\s+)?def\s+(\w+)/g, /\bclass\s+(\w+)/g, /^[ \t]*(\w+)\s*=/gm]
  if (extension === 'go') return [/\bfunc\s+(?:\([^)]*\)\s*)?(\w+)/g, /\btype\s+(\w+)/g, /\b(?:var|const)\s+(\w+)/g]
  if (extension === 'rs') return [/\bfn\s+(\w+)/g, /\b(?:struct|enum|trait|type|const|static|mod)\s+(\w+)/g]
  if (extension === 'rb') return [/\bdef\s+(?:self\.)?(\w+)/g, /\bclass\s+(\w+)/g]
  if (extension === 'sh' || extension === 'bash' || extension === 'zsh') return [/^[ \t]*(\w+)\s*\(\)\s*\{/gm]
  if (['c', 'h', 'cc', 'cpp', 'cxx', 'hh', 'hpp', 'hxx', 'cs', 'java', 'kt', 'kts', 'scala', 'dart', 'swift'].includes(extension)) {
    return [
      /\b(?:class|interface|struct|enum|record|protocol|actor|object)\s+(\w+)/g,
      /\b(?:fun|func|function)\s+(\w+)/g,
      /\b(?:const|let|var)\s+(\w+)/g,
    ]
  }
  return []
}

function firstIdentifierPosition(text: string, name: string): number {
  let start = 0
  while (start < text.length) {
    const index = text.indexOf(name, start)
    if (index < 0) return -1
    const before = text[index - 1] ?? ''
    const after = text[index + name.length] ?? ''
    if (!isIdentifierPart(before) && !isIdentifierPart(after)) {
      const pointer = definitionPointerAt(text, index + Math.min(1, name.length - 1))
      if (pointer?.kind === 'identifier' && pointer.name === name) return index
    }
    start = index + name.length
  }
  return -1
}

export function definitionCandidates(text: string, path: string): readonly DefinitionCandidate[] {
  const candidates = new Map<string, { readonly name: string; readonly position: number; readonly target: DefinitionTarget | null }>()
  for (const pattern of declarationNamePatterns(path)) {
    let match: RegExpExecArray | null
    while ((match = pattern.exec(text)) !== null) {
      const name = match[1]
      if (name === undefined || name === '') continue
      if (!candidates.has(name)) {
        const position = match.index + match[0].lastIndexOf(name)
        const at = lineColumnAt(text, position)
        candidates.set(name, { name, position, target: { path, line: at.line, column: at.column } })
      }
    }
  }
  const imports = importBindings(text)
  for (const name of imports.keys()) {
    if (candidates.has(name)) continue
    const position = firstIdentifierPosition(text, name)
    if (position >= 0) candidates.set(name, { name, position, target: null })
  }
  return [...candidates.values()].map(candidate => ({
    ...candidate,
    imported: imports.has(candidate.name),
  }))
}

function findDefaultExport(text: string, path: string): DefinitionTarget | null {
  const pattern = /\bexport\s+default\s+(?:(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*))/
  const match = pattern.exec(text)
  if (match !== null) {
    const name = match[1] ?? match[2] ?? match[3]
    if (name !== undefined) {
      const definition = findDefinitionInText(text, name, path)
      if (definition !== null) return definition
    }
  }
  const index = text.search(/\bexport\s+default\b/)
  if (index < 0) return null
  const at = lineColumnAt(text, index)
  return { path, line: at.line, column: at.column }
}

function normalizeWorkspacePath(value: string): string | null {
  const pieces: string[] = []
  for (const piece of value.replaceAll('\\', '/').split('/')) {
    if (piece === '' || piece === '.') continue
    if (piece === '..') {
      if (pieces.length === 0) return null
      pieces.pop()
      continue
    }
    pieces.push(piece)
  }
  return pieces.join('/')
}

function dirname(path: string): string {
  const index = path.lastIndexOf('/')
  return index < 0 ? '' : path.slice(0, index)
}

function joinPath(base: string, child: string): string | null {
  const joined = base === '' ? child : `${base}/${child}`
  return normalizeWorkspacePath(joined)
}

function resolveCandidates(base: string, paths: ReadonlySet<string>): string | null {
  if (paths.has(base)) return base
  for (const extension of DECLARATION_EXTENSIONS) {
    const candidate = `${base}${extension}`
    if (paths.has(candidate)) return candidate
  }
  for (const extension of DECLARATION_EXTENSIONS) {
    const candidate = `${base}/index${extension}`
    if (paths.has(candidate)) return candidate
  }
  const extension = /\.[^./]+$/.exec(base)?.[0]
  if (extension !== undefined && SWAP_EXTENSIONS[extension] !== undefined) {
    const stem = base.slice(0, -extension.length)
    for (const swap of SWAP_EXTENSIONS[extension] ?? []) {
      const candidate = `${stem}${swap}`
      if (paths.has(candidate)) return candidate
    }
  }
  return null
}

function matchAlias(rule: PathAliasRule, specifier: string): string | null {
  const star = rule.pattern.indexOf('*')
  if (star < 0) return rule.pattern === specifier ? '' : null
  const prefix = rule.pattern.slice(0, star)
  const suffix = rule.pattern.slice(star + 1)
  if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return null
  if (specifier.length < prefix.length + suffix.length) return null
  return specifier.slice(prefix.length, specifier.length - suffix.length)
}

export function resolveImportPath(
  fromPath: string,
  specifier: string,
  paths: ReadonlySet<string>,
  aliases: readonly PathAliasRule[] = [],
): string | null {
  const clean = specifier.split(/[?#]/, 1)[0] ?? ''
  if (clean === '' || /^[a-z]+:/i.test(clean)) return null
  const candidates: string[] = []
  if (clean.startsWith('.')) {
    const candidate = joinPath(dirname(fromPath), clean)
    if (candidate !== null) candidates.push(candidate)
  } else if (clean.startsWith('/')) {
    const candidate = normalizeWorkspacePath(clean.slice(1))
    if (candidate !== null) candidates.push(candidate)
  } else {
    for (const rule of aliases) {
      const capture = matchAlias(rule, clean)
      if (capture === null) continue
      for (const target of rule.targets) {
        const candidate = normalizeWorkspacePath(target.replace('*', capture))
        if (candidate !== null) candidates.push(candidate)
      }
    }
    if (clean.startsWith('@/')) {
      const fallback = joinPath('src', clean.slice(2))
      if (fallback !== null) candidates.push(fallback)
    }
    const rooted = normalizeWorkspacePath(clean)
    if (rooted !== null) candidates.push(rooted)
  }
  for (const candidate of candidates) {
    const resolved = resolveCandidates(candidate, paths)
    if (resolved !== null) return resolved
  }
  return null
}

function stripJsonComments(text: string): string {
  let result = ''
  let quote: string | null = null
  let lineComment = false
  let blockComment = false
  for (let cursor = 0; cursor < text.length; cursor += 1) {
    const char = text[cursor] ?? ''
    const next = text[cursor + 1] ?? ''
    if (lineComment) {
      if (char === '\n') {
        lineComment = false
        result += char
      }
      continue
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false
        cursor += 1
      } else if (char === '\n') {
        result += char
      }
      continue
    }
    if (quote !== null) {
      result += char
      if (char === quote && !isEscaped(text, cursor)) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      result += char
    } else if (char === '/' && next === '/') {
      lineComment = true
      cursor += 1
    } else if (char === '/' && next === '*') {
      blockComment = true
      cursor += 1
    } else {
      result += char
    }
  }
  return result.replace(/,\s*([}\]])/g, '$1')
}

function parseJsonWithComments(text: string): unknown {
  try {
    return JSON.parse(stripJsonComments(text))
  } catch {
    return null
  }
}

export function parsePathAliasRules(text: string, configPath: string): readonly PathAliasRule[] {
  const value = parseJsonWithComments(text)
  if (typeof value !== 'object' || value === null) return []
  const options = (value as { readonly compilerOptions?: unknown }).compilerOptions
  if (typeof options !== 'object' || options === null) return []
  const compilerOptions = options as { readonly baseUrl?: unknown; readonly paths?: unknown }
  const configDir = dirname(configPath)
  const baseUrl = typeof compilerOptions.baseUrl === 'string'
    ? joinPath(configDir, compilerOptions.baseUrl) ?? configDir
    : configDir
  if (typeof compilerOptions.paths !== 'object' || compilerOptions.paths === null) return []
  const rules: PathAliasRule[] = []
  for (const [pattern, rawTargets] of Object.entries(compilerOptions.paths)) {
    if (!Array.isArray(rawTargets)) continue
    const targets: string[] = []
    for (const target of rawTargets) {
      if (typeof target !== 'string') continue
      const resolved = joinPath(baseUrl, target)
      if (resolved !== null) targets.push(resolved)
    }
    if (targets.length > 0) rules.push({ pattern, targets })
  }
  return rules
}

async function readPathAliasRules(files: DefinitionFiles, paths: readonly string[], fromPath: string): Promise<readonly PathAliasRule[]> {
  const directories = new Set<string>()
  let directory = dirname(fromPath)
  while (true) {
    directories.add(directory)
    if (directory === '') break
    directory = dirname(directory)
  }
  const configs = paths
    .filter(path => /(?:^|\/)(?:tsconfig|jsconfig)[^/]*\.json$/i.test(path) && directories.has(dirname(path)))
    .sort((left, right) => dirname(right).length - dirname(left).length)
    .slice(0, 12)
  const rules: PathAliasRule[] = []
  for (const config of configs) {
    const text = await files.readText(config)
    if (text !== null) rules.push(...parsePathAliasRules(text, config))
  }
  return rules
}

async function resolveExportedSymbol(
  path: string,
  name: string,
  files: DefinitionFiles,
  seen: Set<string>,
  resolvePath: (fromPath: string, specifier: string) => string | null,
): Promise<DefinitionTarget | null> {
  const key = `${path}\0${name}`
  if (seen.has(key)) return null
  seen.add(key)
  const text = await files.readText(path)
  if (text === null) return null
  if (name === 'default') return findDefaultExport(text, path)
  const local = findDefinitionInText(text, name, path)
  if (local !== null) return local
  for (const link of exportLinks(text)) {
    if (link.namespace === name) {
      const target = resolvePath(path, link.source)
      if (target !== null) return { path: target, line: 1, column: 1 }
    }
    const named = link.names.find(item => item.local === name)
    if (named !== undefined) {
      const target = resolvePath(path, link.source)
      if (target !== null) {
        const result = await resolveExportedSymbol(target, named.imported, files, seen, resolvePath)
        if (result !== null) return result
        return { path: target, line: 1, column: 1 }
      }
    }
    if (link.star) {
      const target = resolvePath(path, link.source)
      if (target === null) continue
      const result = await resolveExportedSymbol(target, name, files, seen, resolvePath)
      if (result !== null) return result
    }
  }
  const alias = localExportAliases(text).get(name)
  if (alias !== undefined) {
    const definition = findDefinitionInText(text, alias, path)
    if (definition !== null) return definition
  }
  return null
}

async function globalDefinition(
  name: string,
  files: DefinitionFiles,
  path: string,
): Promise<DefinitionTarget | null> {
  const search = files.searchSymbol
  if (search === undefined) return null
  const matches = await search(name)
  const candidates = new Set<string>()
  for (const match of matches) {
    if (match.path === path) continue
    const previewDefinition = findDefinitionInText(match.preview, name, match.path)
    if (previewDefinition !== null && candidates.size < 12) candidates.add(match.path)
  }
  for (const candidate of candidates) {
    const text = await files.readText(candidate)
    if (text === null) continue
    const definition = findDefinitionInText(text, name, candidate)
    if (definition !== null) return definition
  }
  return null
}

export async function resolveDefinitionAt(source: DefinitionSource, files: DefinitionFiles): Promise<DefinitionTarget | null> {
  const pointer = definitionPointerAt(source.text, source.position)
  if (pointer === null) return null
  const paths = await files.listPaths()
  const pathSet = new Set(paths)
  const aliases = await readPathAliasRules(files, paths, source.path)
  const resolvePath = (fromPath: string, specifier: string): string | null =>
    resolveImportPath(fromPath, specifier, pathSet, aliases)

  if (pointer.kind === 'path') {
    const target = resolvePath(source.path, pointer.specifier)
    return target === null ? null : { path: target, line: 1, column: 1 }
  }

  const bindings = importBindings(source.text)
  if (pointer.qualifier !== null) {
    const imported = bindings.get(pointer.qualifier)
    if (imported === undefined) return null
    const target = resolvePath(source.path, imported.source)
    if (target === null) return null
    const definition = await resolveExportedSymbol(target, pointer.name, files, new Set(), resolvePath)
    return definition ?? { path: target, line: 1, column: 1 }
  }
  const binding = bindings.get(pointer.name)
  if (binding !== undefined) {
    const target = resolvePath(source.path, binding.source)
    if (target === null) return null
    if (binding.kind === 'namespace') return { path: target, line: 1, column: 1 }
    const importedName = binding.kind === 'default' ? 'default' : binding.importedName ?? pointer.name
    const definition = await resolveExportedSymbol(target, importedName, files, new Set(), resolvePath)
    return definition ?? { path: target, line: 1, column: 1 }
  }
  const local = findDefinitionInText(source.text, pointer.name, source.path)
  if (local !== null) return local
  return globalDefinition(pointer.name, files, source.path)
}
