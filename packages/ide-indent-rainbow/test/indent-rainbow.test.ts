import { describe, expect, test } from 'bun:test'
import { getIdeEditorContributions } from '../../ide/src/client/editor-extension-api.ts'
import { indentSegments, registerPlugin } from '../src/client/plugin.ts'

describe('Indent Rainbow plugin', () => {
  test('splits indentation into alternating groups and marks partial tab stops', () => {
    expect(indentSegments('    const value = 1', 2)).toEqual([
      { from: 0, to: 2, level: 0 },
      { from: 2, to: 4, level: 1 },
    ])
    expect(indentSegments('\t\tconst value = 1', 2)).toEqual([
      { from: 0, to: 1, level: 0 },
      { from: 1, to: 2, level: 1 },
    ])
    expect(indentSegments('   odd', 2)).toEqual([
      { from: 0, to: 2, level: 0 },
      { from: 2, to: 3, level: 1, misaligned: true },
    ])
    expect(indentSegments('const value = 1', 2)).toEqual([])
  })

  test('registers its own contribution and removes it on dispose', () => {
    const dispose = registerPlugin()
    expect(getIdeEditorContributions().some(item => item.id === 'ide-indent-rainbow')).toBe(true)
    dispose()
    expect(getIdeEditorContributions().some(item => item.id === 'ide-indent-rainbow')).toBe(false)
  })
})
