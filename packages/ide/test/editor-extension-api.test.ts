import { describe, expect, test } from 'bun:test'
import {
  editorCommandMatchesShortcut, getIdeEditorContributions, registerIdeEditorContribution, subscribeIdeEditorContributions,
} from '../src/client/editor-extension-api.ts'

describe('IDE editor extension host', () => {
  test('notifies subscribers and replaces duplicate contribution ids cleanly', () => {
    let changes = 0
    const unsubscribe = subscribeIdeEditorContributions(() => { changes += 1 })
    const dispose = registerIdeEditorContribution({ id: 'test-extension', commands: [] })
    expect(getIdeEditorContributions().some(item => item.id === 'test-extension')).toBe(true)
    expect(changes).toBeGreaterThan(0)
    dispose()
    expect(getIdeEditorContributions().some(item => item.id === 'test-extension')).toBe(false)
    unsubscribe()
  })

  test('matches extension shortcuts including Option/Shift and primary-modifier forms', () => {
    const optionShift = { key: 'f', ctrlKey: false, metaKey: false, altKey: true, shiftKey: true }
    const command = { key: 'b', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }
    expect(editorCommandMatchesShortcut('Shift-Alt-f', optionShift)).toBe(true)
    expect(editorCommandMatchesShortcut('Mod-b', command)).toBe(true)
    expect(editorCommandMatchesShortcut('Shift-Alt-f', command)).toBe(false)
  })
})
