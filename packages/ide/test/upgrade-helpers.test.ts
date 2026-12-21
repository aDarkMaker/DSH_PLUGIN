import { describe, expect, test } from 'bun:test'
import { fuzzyRanges, orderQuickFiles, scoreFile } from '../src/client/file-search.ts'
import { defaultPreviewMode, previewKindFor } from '../src/client/PreviewPane.tsx'
import { parseIdeUiRestore } from '../src/client/ui-restore.ts'

describe('IDE file search helpers', () => {
  test('matches subsequences and prefers filename matches', () => {
    expect(fuzzyRanges('IdeBottomPanel.tsx', 'ibp')).toEqual([{ start: 0, end: 1 }, { start: 3, end: 4 }, { start: 9, end: 10 }])
    const ranked = ['src/client/IdePage.tsx', 'packages/ide/README.md', 'src/server/page.ts']
      .map(path => ({ path, score: scoreFile(path, 'idepage') }))
      .filter((item): item is { path: string; score: number } => item.score !== null)
      .sort((left, right) => right.score - left.score)
    expect(ranked[0]?.path).toBe('src/client/IdePage.tsx')
    expect(scoreFile('src/main.ts', 'zzz')).toBeNull()
  })

  test('shows persisted recent files first for an empty Quick Open query', () => {
    const ordered = orderQuickFiles(['src/foo.ts', 'README.md', 'src/bar.ts'], ['src/bar.ts', 'missing.ts', 'src/bar.ts'])
    expect(ordered[0]).toBe('src/bar.ts')
    expect(new Set(ordered.slice(1))).toEqual(new Set(['src/foo.ts', 'README.md']))
  })
})

describe('IDE preview classification', () => {
  test('routes README, markdown, images and CSV to renderable surfaces', () => {
    expect(previewKindFor('README.md')).toBe('markdown')
    expect(defaultPreviewMode('README.md')).toBe('preview')
    expect(defaultPreviewMode('docs/guide.md')).toBe('source')
    expect(previewKindFor('assets/logo.SVG')).toBe('image')
    expect(previewKindFor('data/table.tsv')).toBe('csv')
    expect(previewKindFor('src/index.tsx')).toBeNull()
  })
})

describe('IDE session UI restoration', () => {
  test('normalizes persisted tabs, active file and expanded directories', () => {
    expect(parseIdeUiRestore(JSON.stringify({
      tabs: ['src/a.ts', 'src/b.ts', 'src/a.ts', 4],
      active: 'missing.ts',
      expanded: ['src', '', 'src'],
    }))).toEqual({
      tabs: ['src/a.ts', 'src/b.ts'],
      active: 'src/a.ts',
      expanded: ['', 'src'],
    })
    expect(parseIdeUiRestore('not json')).toBeNull()
  })
})
