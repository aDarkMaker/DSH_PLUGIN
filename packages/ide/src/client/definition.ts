import { fileLanguageKey } from './language.ts'
import type { DefinitionFiles, DefinitionSource, DefinitionTarget } from './definition-types.ts'
import { JS_LIKE, escapeRegExp, isIdentifierStart, lineColumnAt } from './definition-text.ts'
import {
  definitionPointerAt, exportLinks, importBindings, localExportAliases,
} from './definition-syntax.ts'
import { readPathAliasRules, resolveImportPath } from './definition-paths.ts'

export type {
  DefinitionCandidate, DefinitionFiles, DefinitionHoverInfo, DefinitionSearchMatch, DefinitionSource, DefinitionTarget,
  DefinitionPointer, PathAliasRule,
} from './definition-types.ts'
export { definitionPointerAt } from './definition-syntax.ts'
export { definitionHoverInfo, definitionHoverInfoFromLines, definitionCandidates } from './definition-hover.ts'
export { resolveImportPath, parsePathAliasRules } from './definition-paths.ts'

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
