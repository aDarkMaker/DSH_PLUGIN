import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { TREE_CLOSE_MS, TREE_OPEN_MS, TREE_SETTLE_MS, prefersReducedMotion } from '../src/client/motion.ts'

const codeEditor = readFileSync(path.join(import.meta.dir, '../src/client/CodeEditor.tsx'), 'utf8')
const foldMarker = readFileSync(path.join(import.meta.dir, '../src/client/fold-marker.ts'), 'utf8')

describe('IDE motion timings', () => {
  test('keeps the tree settle window long enough to cover close and rail cross-fade', () => {
    expect(TREE_OPEN_MS).toBeLessThan(TREE_SETTLE_MS)
    expect(TREE_CLOSE_MS).toBeLessThan(TREE_SETTLE_MS)
  })

  test('switches editor files without animating the code content', () => {
    expect(codeEditor).not.toContain('FILE_SWITCH_MS')
    expect(codeEditor).not.toContain('.dom.animate(')
    expect(codeEditor).not.toContain('{ opacity: 0.55')
  })

  test('limits fold motion to the gutter chevron instead of animating code lines', () => {
    expect(codeEditor).toContain("foldGutter({ markerDOM: open => buildFoldMarker(open, animateFoldMarkers.current) })")
    expect(foldMarker).toContain('gps-ide-foldChevron')
    expect(codeEditor).not.toContain('gps-ide-foldCollapse')
    expect(codeEditor).not.toContain('gps-ide-foldReveal')
  })

  test('reports no reduced-motion preference without a browser window', () => {
    expect(prefersReducedMotion()).toBe(false)
  })
})
