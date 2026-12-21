import { describe, expect, test } from 'bun:test'
import { annotationMatches, registerPlugin } from '../src/client/plugin.ts'

describe('TODO Highlight plugin', () => {
  test('finds uppercase TODO-family markers without matching inside ordinary words', () => {
    expect(annotationMatches('// TODO: later, then FIXME now')).toEqual([
      { from: 3, to: 7, value: 'todo' },
      { from: 21, to: 26, value: 'fixme' },
    ])
    expect(annotationMatches('// REVIEW: OPTIMIZE this').map(match => match.value)).toEqual(['review', 'optimize'])
    expect(annotationMatches('TODOS and todo do not count')).toEqual([])
  })
})
