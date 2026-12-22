import { describe, expect, test } from 'bun:test'
import type { IdeEntry } from '../src/types.ts'
import {
  layoutTreeBody, treeBranchOffset, TREE_END, TREE_INDENT, TREE_MAX_INDENT_DEPTH, TREE_MESSAGE_HEIGHT, TREE_PAD, TREE_RADIUS, TREE_ROW,
  TREE_ROW_STEP, TREE_TRUNK,
} from '../src/client/tree-layout.ts'

const file = (path: string): IdeEntry => ({ name: path.slice(path.lastIndexOf('/') + 1), path, kind: 'file' })
const directory = (path: string): IdeEntry => ({ name: path.slice(path.lastIndexOf('/') + 1), path, kind: 'directory' })

describe('IDE tree layout', () => {
  test('nested expanded blocks push following siblings down and keep row centers exact', () => {
    const entries = {
      '': [directory('src'), file('README.md')],
      src: [file('src/main.ts')],
    }
    const body = layoutTreeBody('', entries, new Set(['src']), 'src/main.ts')
    expect(body).not.toBeNull()
    expect(body?.children[0].top).toBe(TREE_PAD)
    expect(body?.children[0].center).toBe(TREE_PAD + TREE_ROW / 2)
    expect(body?.children[0].body?.height).toBe(TREE_PAD * 2 + TREE_ROW)
    expect(body?.children[1].top).toBe(TREE_PAD + TREE_ROW + TREE_PAD * 2 + TREE_ROW)
    expect(body?.height).toBe(TREE_PAD * 2 + TREE_ROW * 3 + TREE_PAD * 2)
  })

  test('the base path is continuous and the reach path only follows the active branch', () => {
    const entries = {
      '': [directory('src'), directory('docs'), file('README.md')],
      src: [file('src/main.ts'), directory('src/ui')],
    }
    const body = layoutTreeBody('', entries, new Set(['src']), 'src/main.ts')
    const child = body?.children[0]
    expect(child?.center).toBeDefined()
    expect(body?.basePath.startsWith(`M ${TREE_TRUNK} 0 V`)).toBe(true)
    expect(body?.basePath.match(/ A /g)?.length).toBe(3)
    expect(body?.reachPath?.startsWith(`M ${TREE_TRUNK} 0 V`)).toBe(true)
    expect(body?.reachPath).toContain(`H ${TREE_END}`)
    expect(body?.reachPath).not.toBeNull()
  })

  test('deep directories use a compact indent step and keep a valid rail radius', () => {
    expect(TREE_INDENT).toBeLessThanOrEqual(20)
    expect(TREE_ROW_STEP).toBe(12)
    expect(TREE_END).toBeGreaterThanOrEqual(TREE_TRUNK + TREE_RADIUS)
    expect(treeBranchOffset(0)).toBe(0)
    expect(treeBranchOffset(1)).toBe(TREE_ROW_STEP)
    expect(treeBranchOffset(TREE_MAX_INDENT_DEPTH - 1)).toBe(TREE_ROW_STEP)
    expect(treeBranchOffset(TREE_MAX_INDENT_DEPTH)).toBe(0)
    expect(treeBranchOffset(TREE_MAX_INDENT_DEPTH + 4)).toBe(0)
  })

  test('an expanded directory without loaded entries reserves no placeholder row', () => {
    const entries = { '': [directory('src'), file('README.md')] }
    const body = layoutTreeBody('', entries, new Set(['src']), null)
    expect(body?.children[0].height).toBe(TREE_ROW)
    expect(body?.children[0].body).toBeNull()
    expect(body?.children[1].center - body?.children[0].center).toBe(TREE_ROW)
    expect(body?.reachPath).toBeNull()
  })

  test('an explicit error message still reserves its message row', () => {
    const entries = { '': [directory('src'), file('README.md')] }
    const body = layoutTreeBody('', entries, new Set(['src']), null, new Set(['src']))
    expect(body?.children[0].height).toBe(TREE_ROW + TREE_MESSAGE_HEIGHT)
    expect(body?.children[0].body).toBeNull()
    expect(body?.children[1].center - body?.children[0].center).toBe(TREE_ROW + TREE_MESSAGE_HEIGHT)
  })
})
