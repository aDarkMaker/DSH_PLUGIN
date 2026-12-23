import type { DefinitionFiles, PathAliasRule } from './definition-types.ts'
import { isEscaped } from './definition-text.ts'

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

export async function readPathAliasRules(files: DefinitionFiles, paths: readonly string[], fromPath: string): Promise<readonly PathAliasRule[]> {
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
