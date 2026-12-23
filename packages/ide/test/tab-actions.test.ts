import { describe, expect, test } from 'bun:test'
import { nextActiveTab, tabCloseTargets } from '../src/client/tab-actions.ts'

describe('IDE tab close commands', () => {
  const tabs = ['a.ts', 'b.ts', 'c.ts', 'd.ts']

  test('derives the targets for close current, others, left, right and all', () => {
    expect(tabCloseTargets(tabs, 'c.ts', 'close')).toEqual(['c.ts'])
    expect(tabCloseTargets(tabs, 'c.ts', 'closeOthers')).toEqual(['a.ts', 'b.ts', 'd.ts'])
    expect(tabCloseTargets(tabs, 'c.ts', 'closeLeft')).toEqual(['a.ts', 'b.ts'])
    expect(tabCloseTargets(tabs, 'c.ts', 'closeRight')).toEqual(['d.ts'])
    expect(tabCloseTargets(tabs, 'c.ts', 'closeAll')).toEqual(tabs)
    expect(tabCloseTargets(tabs, 'missing.ts', 'closeOthers')).toEqual([])
  })

  test('chooses the next surviving tab to the right, then left, and keeps an unaffected active tab', () => {
    expect(nextActiveTab(tabs, 'b.ts', new Set(['b.ts']))).toBe('c.ts')
    expect(nextActiveTab(tabs, 'd.ts', new Set(['c.ts', 'd.ts']))).toBe('b.ts')
    expect(nextActiveTab(tabs, 'b.ts', new Set(['a.ts', 'd.ts']))).toBe('b.ts')
    expect(nextActiveTab(tabs, 'a.ts', new Set(tabs))).toBeNull()
  })
})
