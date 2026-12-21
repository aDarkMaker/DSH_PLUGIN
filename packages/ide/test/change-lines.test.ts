import { describe, expect, test } from 'bun:test'
import { changedLineNumbers } from '../src/client/change-lines.ts'

describe('IDE external change lines', () => {
  test('no change produces no decoration inputs', () => {
    expect(changedLineNumbers('one\ntwo', 'one\ntwo')).toEqual([])
  })

  test('reports new line numbers for multiple small hunks', () => {
    expect(changedLineNumbers('one\ntwo\nthree\nfour', 'one\nTWO\nthree\nFOUR')).toEqual([2, 4])
  })

  test('reports inserted lines and avoids unchanged context', () => {
    expect(changedLineNumbers('a\nb\nc', 'a\nb\nnew\nc')).toEqual([3])
  })
})
