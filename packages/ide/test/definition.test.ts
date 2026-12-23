import { describe, expect, test } from 'bun:test'
import {
  definitionCandidates, definitionHoverInfo, definitionPointerAt, findDefinitionInText, parsePathAliasRules,
  resolveDefinitionAt, resolveImportPath,
  type DefinitionFiles, type DefinitionSearchMatch,
} from '../src/client/definition.ts'

const main = [
  "import { form } from './form'",
  "import Form, { helper as runHelper } from '@/components/Form'",
  "import * as utils from './lib'",
  "import './styles.css'",
  'function localSubmit() {',
  '  return form({})',
  '}',
  'const result = runHelper(Form)',
  'utils.readForm()',
  'localSubmit()',
].join('\n')

const sources: Readonly<Record<string, string>> = {
  'tsconfig.json': '{"compilerOptions":{"baseUrl":".","paths":{"@/*":["src/*"]}}}',
  'src/main.ts': main,
  'src/form.ts': 'export function form(input: unknown) {\n  return input\n}\n',
  'src/components/Form.tsx': 'export function helper() {}\nexport default function Form() {}\n',
  'src/lib/index.ts': 'export const readForm = 1\n',
  'src/styles.css': '.form { display: block }\n',
}

interface TestFileOptions {
  readonly extra?: Readonly<Record<string, string>>
  readonly search?: (name: string, paths: readonly string[], read: (path: string) => string | undefined) => readonly DefinitionSearchMatch[]
}

function testFiles(options: TestFileOptions = {}): DefinitionFiles {
  const all = { ...sources, ...(options.extra ?? {}) }
  return {
    listPaths: async () => Object.keys(all),
    readText: async path => all[path] ?? null,
    searchSymbol: async name => options.search?.(name, Object.keys(all), path => all[path]) ?? [],
  }
}

function at(text: string, needle: string, offset = 1, last = false): number {
  const index = last ? text.lastIndexOf(needle) : text.indexOf(needle)
  expect(index).toBeGreaterThanOrEqual(0)
  return index + offset
}

describe('IDE go to definition', () => {
  test('finds a local function, a relative import target, and an aliased default import', async () => {
    const local = at(main, 'localSubmit()', 1, true)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: local }, testFiles())).toEqual({
      path: 'src/main.ts', line: 5, column: 10,
    })
    const path = at(main, "./form", 2)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: path }, testFiles())).toEqual({
      path: 'src/form.ts', line: 1, column: 1,
    })
    const usage = at(main, 'form({})', 1)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: usage }, testFiles())).toEqual({
      path: 'src/form.ts', line: 1, column: 17,
    })
    const defaultUsage = at(main, 'runHelper(Form)', 10)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: defaultUsage }, testFiles())).toEqual({
      path: 'src/components/Form.tsx', line: 2, column: 25,
    })
  })

  test('resolves named aliases, namespace members, and extensionless or extension-swapped imports', async () => {
    const helperUsage = at(main, 'runHelper(Form)', 1)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: helperUsage }, testFiles())).toEqual({
      path: 'src/components/Form.tsx', line: 1, column: 17,
    })
    const member = at(main, 'readForm()', 1)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: main, position: member }, testFiles())).toEqual({
      path: 'src/lib/index.ts', line: 1, column: 14,
    })
    const paths = new Set(['src/form.ts', 'src/components/Form.tsx', 'src/lib/index.ts'])
    expect(resolveImportPath('src/main.ts', './form', paths)).toBe('src/form.ts')
    expect(resolveImportPath('src/main.ts', './form.js', paths)).toBe('src/form.ts')
    expect(resolveImportPath('src/main.ts', './lib', paths)).toBe('src/lib/index.ts')
  })

  test('uses tsconfig path aliases and strips URL queries from file specifiers', async () => {
    const paths = new Set(['src/components/Form.tsx'])
    const aliases = parsePathAliasRules(sources['tsconfig.json'] ?? '', 'tsconfig.json')
    expect(resolveImportPath('src/main.ts', '@/components/Form', paths, aliases)).toBe('src/components/Form.tsx')
    const withQuery = at(main, "./form", 2)
    const literalStart = main.indexOf("'./form'")
    expect(definitionPointerAt(main, withQuery)).toEqual({
      kind: 'path', specifier: './form', from: literalStart, to: literalStart + "'./form'".length,
    })
    expect(resolveImportPath('src/main.ts', './form?raw', new Set(['src/form.ts']))).toBe('src/form.ts')
  })

  test('uses the nearest nested tsconfig for monorepo path aliases', async () => {
    const text = "import { mediaUri } from '@/lib/media'\nmediaUri('photo.png')\n"
    const files = testFiles({
      extra: {
        'apps/mobile/tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
        'apps/mobile/src/lib/media.ts': 'export function mediaUri() {}\n',
      },
    })
    expect(await resolveDefinitionAt({
      path: 'apps/mobile/src/components/account-card.tsx', text, position: at(text, 'mediaUri', 1, true),
    }, files)).toEqual({ path: 'apps/mobile/src/lib/media.ts', line: 1, column: 17 })
  })

  test('finds a symbol elsewhere in the workspace through the search fallback', async () => {
    const text = 'export function caller() {\n  return globalThing()\n}\n'
    const extra = { 'src/global.ts': 'export function globalThing() {}\n' }
    const files = testFiles({
      extra,
      search: name => {
        if (name !== 'globalThing') return []
        return [{ path: 'src/global.ts', line: 1, column: 17, preview: 'export function globalThing() {}' }]
      },
    })
    const position = at(text, 'globalThing()', 1)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text, position }, files)).toEqual({
      path: 'src/global.ts', line: 1, column: 17,
    })
  })

  test('follows a re-export and reads CommonJS destructuring aliases', async () => {
    const barrel = "import { submitForm } from './index'\nsubmitForm()\n"
    const barrelFiles = testFiles({ extra: { 'src/index.ts': "export { form as submitForm } from './form'\n" } })
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: barrel, position: at(barrel, 'submitForm()', 1) }, barrelFiles)).toEqual({
      path: 'src/form.ts', line: 1, column: 17,
    })
    const common = "const { form: localForm } = require('./form')\nlocalForm(1)\n"
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: common, position: at(common, 'localForm(1)', 1) }, testFiles())).toEqual({
      path: 'src/form.ts', line: 1, column: 17,
    })
  })

  test('returns no target for an external package or an unresolvable token', async () => {
    const external = "import { thing } from 'react'\nthing()\n"
    const position = at(external, 'thing()', 1, true)
    expect(await resolveDefinitionAt({ path: 'src/main.ts', text: external, position }, testFiles())).toBeNull()
    expect(definitionPointerAt('const value = 1', 12)).toBeNull()
  })

  test('recognizes identifiers, dotted qualifiers and multiline import paths at the pointer', () => {
    expect(definitionPointerAt('const result = form()', 16)).toEqual({ kind: 'identifier', name: 'form', qualifier: null, from: 15, to: 19 })
    expect(definitionPointerAt('utils.readForm()', 8)).toEqual({ kind: 'identifier', name: 'readForm', qualifier: 'utils', from: 6, to: 14 })
    const text = "import { form } from './form'"
    expect(definitionPointerAt(text, text.indexOf('./form') + 1)).toEqual({
      kind: 'path', specifier: './form', from: text.indexOf("'./form'"), to: text.indexOf("'./form'") + "'./form'".length,
    })
    expect(findDefinitionInText('const form = () => 1', 'form', 'src/form.ts')).toEqual({ path: 'src/form.ts', line: 1, column: 7 })
  })

  test('builds a hover card from the declaration signature and its adjacent documentation', () => {
    const text = [
      '/** Formats a value for the active locale. */',
      'export function formatValue(',
      '  value: number,',
      '  mode: string,',
      '): string {',
      '  return mode + value',
      '}',
    ].join('\n')
    const info = definitionHoverInfo(text, { path: 'src/format.ts', line: 2, column: 17 })
    expect(info.signature).toBe('export function formatValue(value: number, mode: string): string')
    expect(info.documentation).toBe('Formats a value for the active locale.')
    expect(info.target).toEqual({ path: 'src/format.ts', line: 2, column: 17 })
    expect(definitionHoverInfo('export const form = 1\n', { path: 'src/form.ts', line: 1, column: 1 }).documentation).toBeNull()
  })

  test('pre-indexes local declarations and imported symbols with their source positions', () => {
    const candidates = definitionCandidates(main, 'src/main.ts')
    expect(candidates.find(candidate => candidate.name === 'localSubmit')).toMatchObject({
      imported: false,
      target: { path: 'src/main.ts', line: 5, column: 10 },
    })
    expect(candidates.find(candidate => candidate.name === 'form')).toMatchObject({ imported: true })
    expect(candidates.find(candidate => candidate.name === 'runHelper')).toMatchObject({ imported: true })
    expect(candidates.find(candidate => candidate.name === 'Form')).toMatchObject({ imported: true })
  })
})
