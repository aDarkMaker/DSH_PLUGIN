export interface FunctionScope {
  readonly startLine: number
  readonly endLine: number
}

const BRACE_LANGUAGES = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts', 'go', 'rs', 'java', 'kt', 'kts', 'cs', 'c', 'h', 'cpp', 'hpp',
  'php', 'swift', 'dart', 'scala', 'css', 'scss', 'sass', 'less',
])

function maskedCode(text: string): string {
  const out = text.split('')
  let state: 'code' | 'single' | 'double' | 'template' | 'line-comment' | 'block-comment' = 'code'
  for (let index = 0; index < out.length; index += 1) {
    const char = out[index]!
    const next = out[index + 1]
    if (state === 'code') {
      if (char === '/' && next === '/') { state = 'line-comment'; out[index] = ' '; out[index + 1] = ';'; index += 1 }
      else if (char === '/' && next === '*') { state = 'block-comment'; out[index] = ' '; out[index + 1] = ' '; index += 1 }
      else if (char === "'") { state = 'single'; out[index] = ' ' }
      else if (char === '"') { state = 'double'; out[index] = ' ' }
      else if (char === '`') { state = 'template'; out[index] = ' ' }
    } else if (state === 'line-comment') {
      if (char === '\n') state = 'code'
      else out[index] = ' '
    } else if (state === 'block-comment') {
      if (char === '*' && next === '/') { out[index] = ' '; out[index + 1] = ' '; index += 1; state = 'code' }
      else if (char !== '\n') out[index] = ' '
    } else {
      const quote = state === 'single' ? "'" : state === 'double' ? '"' : '`'
      if (char === '\\') { out[index] = ' '; if (index + 1 < out.length) { out[index + 1] = ' '; index += 1 } }
      else if (char === quote) { state = 'code'; out[index] = ' ' }
      else if (char !== '\n') out[index] = ' '
    }
  }
  return out.join('')
}

function lineOffsets(text: string): number[] {
  const offsets = [0]
  for (let index = 0; index < text.length; index += 1) if (text[index] === '\n') offsets.push(index + 1)
  return offsets
}

function looksLikeSignature(text: string, extension: string): boolean {
  if (extension === 'py') return /^\s*(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(/.test(text)
  if (extension === 'rb') return /^\s*def\s+\S+/.test(text)
  const keyword = /\b(?:function|fn|func|fun|sub|procedure)\b|=>|\)\s*(?::\s*[^{]+)?\{\s*$/.test(text)
  if (!keyword) return false
  return !/^\s*(?:if|for|while|switch|catch|else|do|try)\b/.test(text)
}

function scopePython(lines: readonly string[], lineIndex: number): FunctionScope | null {
  const first = lines[lineIndex] ?? ''
  if (!looksLikeSignature(first, 'py')) return null
  const indent = first.length - first.trimStart().length
  let endLine = lineIndex
  for (let index = lineIndex + 1; index < lines.length; index += 1) {
    const text = lines[index] ?? ''
    if (text.trim() === '') continue
    const currentIndent = text.length - text.trimStart().length
    if (currentIndent <= indent) break
    endLine = index
  }
  return { startLine: lineIndex, endLine }
}

function lineAtOffset(offsets: readonly number[], offset: number): number {
  let low = 0
  let high = offsets.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (offsets[middle]! <= offset) low = middle
    else high = middle - 1
  }
  return low
}

function signatureStartForOpen(masked: string, offsets: readonly number[], signatureLine: number, openIndex: number): number {
  let depth = 0
  for (let index = openIndex - 1; index >= offsets[signatureLine]!; index -= 1) {
    const character = masked[index]
    if (character === ')') depth += 1
    else if (character === '(') {
      depth -= 1
      if (depth === 0) return lineAtOffset(offsets, index)
    } else if ((character === ';' || character === '}' || character === '{') && depth === 0) break
  }
  return signatureLine
}

function scopeForBraceSignature(text: string, lines: readonly string[], masked: string, offsets: readonly number[], signatureLine: number): FunctionScope | null {
  const start = offsets[signatureLine]!
  let depth = 0
  let openIndex = -1
  const limitLine = Math.min(lines.length - 1, signatureLine + 60)
  const limit = offsets[limitLine]! + (lines[limitLine]?.length ?? 0)
  for (let index = start; index <= limit && index < masked.length; index += 1) {
    const char = masked[index]
    if (char === '(' || char === '[') depth += 1
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1)
    else if (char === '{' && depth === 0) { openIndex = index; break }
    else if (char === ';' && depth === 0) return null
  }
  if (openIndex < 0) return null
  const startLine = signatureStartForOpen(masked, offsets, signatureLine, openIndex)
  const header = masked.slice(offsets[startLine]!, openIndex)
  if (!header.includes('(') && !header.includes('=>') && !/\b(?:function|fn|func)\b/.test(header)) return null
  let balance = 0
  let closeIndex = -1
  for (let index = openIndex; index < masked.length; index += 1) {
    if (masked[index] === '{') balance += 1
    else if (masked[index] === '}') {
      balance -= 1
      if (balance === 0) { closeIndex = index; break }
    }
  }
  if (closeIndex < 0) return null
  return { startLine, endLine: lineAtOffset(offsets, closeIndex) }
}

function pythonScopeContaining(lines: readonly string[], lineIndex: number): FunctionScope | null {
  for (let candidate = lineIndex; candidate >= 0; candidate -= 1) {
    const text = lines[candidate] ?? ''
    if (!looksLikeSignature(text, 'py')) continue
    const scope = scopePython(lines, candidate)
    if (scope !== null && lineIndex <= scope.endLine) return scope
  }
  return null
}

export function functionScopeAtLine(text: string, lineIndex: number, extension: string): FunctionScope | null {
  const lines = text.split('\n')
  if (lineIndex < 0 || lineIndex >= lines.length) return null
  if (extension === 'py') return pythonScopeContaining(lines, lineIndex)
  if (!BRACE_LANGUAGES.has(extension)) return null
  const masked = maskedCode(text)
  const maskedLines = masked.split('\n')
  const offsets = lineOffsets(text)
  for (let candidate = lineIndex; candidate >= 0; candidate -= 1) {
    if (!looksLikeSignature((maskedLines[candidate] ?? '').trim(), extension)) continue
    const scope = scopeForBraceSignature(text, lines, masked, offsets, candidate)
    if (scope !== null && scope.startLine <= lineIndex && lineIndex <= scope.endLine) return scope
  }
  return null
}
