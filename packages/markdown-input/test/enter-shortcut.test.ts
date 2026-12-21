import { describe, expect, test } from 'bun:test'
import { isSubmitEnter } from '../src/client/enter-shortcut.ts'

describe('Markdown composer Enter shortcut', () => {
  test('only bare Ctrl+Enter submits', () => {
    expect(isSubmitEnter({ ctrlKey: true })).toBe(true)
    expect(isSubmitEnter({})).toBe(false)
    expect(isSubmitEnter({ metaKey: true })).toBe(false)
    expect(isSubmitEnter({ ctrlKey: true, metaKey: true })).toBe(false)
    expect(isSubmitEnter({ ctrlKey: true, shiftKey: true })).toBe(false)
    expect(isSubmitEnter({ ctrlKey: true, altKey: true })).toBe(false)
  })
})
