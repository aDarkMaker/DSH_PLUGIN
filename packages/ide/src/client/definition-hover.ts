import { fileLanguageKey } from './language.ts'
import type { DefinitionCandidate, DefinitionHoverInfo, DefinitionTarget } from './definition-types.ts'
import { definitionPointerAt, importBindings } from './definition-syntax.ts'
import { JS_LIKE, isIdentifierPart, lineColumnAt } from './definition-text.ts'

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
