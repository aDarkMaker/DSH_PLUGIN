import { describe, expect, test } from 'bun:test'
import { formatWithPrettier } from '../src/prettier-format.ts'

describe('Prettier plugin Host formatter', () => {
  test('formats TypeScript and reports whether content changed', async () => {
    const result = await formatWithPrettier({ filepath: '/workspace/src/main.ts', content: 'const   value=1' }, new AbortController().signal)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.changed).toBe(true)
      expect(result.value.content).toContain('const value = 1;')
    }
  })
})
