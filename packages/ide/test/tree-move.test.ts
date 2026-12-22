import { describe, expect, test } from 'bun:test'
import type { IdeEntry } from '../src/types.ts'
import { moveDestination, moveTargetBlock } from '../src/client/tree-move.ts'

const file: IdeEntry = { name: 'guide.md', path: 'docs/guide.md', kind: 'file' }
const folder: IdeEntry = { name: 'docs', path: 'docs', kind: 'directory' }

describe('IDE tree move rules', () => {
  test('computes the destination while preserving the original name', () => {
    expect(moveDestination(file, 'notes')).toBe('notes/guide.md')
    expect(moveDestination(file, '')).toBe('guide.md')
    expect(moveDestination(folder, 'archive')).toBe('archive/docs')
  })

  test('accepts folder and root destinations without name conflicts', () => {
    expect(moveTargetBlock(file, 'notes', [])).toBeNull()
    expect(moveTargetBlock(file, '')).toBeNull()
    expect(moveTargetBlock(folder, 'archive')).toBeNull()
  })

  test('blocks drops that do nothing, would nest a folder inside itself, or overwrite a name', () => {
    expect(moveTargetBlock(file, 'docs')).toBe('same-parent')
    expect(moveTargetBlock(folder, 'docs')).toBe('self-or-descendant')
    expect(moveTargetBlock(folder, 'docs/archive')).toBe('self-or-descendant')
    expect(moveTargetBlock(file, 'notes', [{ name: 'guide.md', path: 'notes/guide.md', kind: 'file' }])).toBe('conflict')
  })
})
