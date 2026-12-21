import { describe, expect, test } from 'bun:test'
import { csvFieldRanges } from '../src/client/plugin.ts'

describe('Rainbow CSV plugin', () => {
  test('keeps quoted delimiters in a field and tracks empty columns', () => {
    expect(csvFieldRanges('a,"b,c",d', ',')).toEqual([
      { from: 0, to: 1, value: 'a' },
      { from: 2, to: 7, value: '"b,c"' },
      { from: 8, to: 9, value: 'd' },
    ])
    expect(csvFieldRanges('a,,c', ',')).toEqual([
      { from: 0, to: 1, value: 'a' },
      { from: 2, to: 2, value: '' },
      { from: 3, to: 4, value: 'c' },
    ])
  })
})
