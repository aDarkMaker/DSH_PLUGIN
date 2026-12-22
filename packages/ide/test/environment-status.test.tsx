import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  saved[key] = globals[key]
  try {
    globals[key] = key === 'window'
      ? window
      : key === 'document'
        ? window.document
        : (window as unknown as Record<string, unknown>)[key]
  } catch {}
}
const rtl = await import('@testing-library/react')
const { cleanup, fireEvent, render, waitFor } = rtl
const { EnvironmentStatusBar } = await import('../src/client/EnvironmentStatus.tsx')
import type { CodeIdeRemote } from '../src/client/api.ts'
import type { IdeTypecheckResult } from '../src/types.ts'

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const t = (key: string): string => key
const result: IdeTypecheckResult = {
  state: 'errors',
  errors: 1,
  warnings: 0,
  durationMs: 5,
  diagnostics: [{ path: 'src/app.ts', line: 4, column: 2, code: 'TS2322', message: 'Bad type' }],
}

function fakeApi(): CodeIdeRemote {
  return {
    environment: async () => ({ ok: true, value: { frameworks: [], runtimes: [] } }),
    typecheck: async () => ({ ok: true, value: result }),
  } as unknown as CodeIdeRemote
}

describe('IDE TypeScript status dialog', () => {
  test('opens a centered modal dialog and navigates to a diagnostic', async () => {
    const openedDiagnostics: unknown[] = []
    let openChanges = 0
    const view = render(
      <EnvironmentStatusBar
        api={fakeApi()}
        sessionId="session-1"
        root="/workspace"
        t={t}
        checkSignal={0}
        environmentSignal={0}
        onOpenDiagnostic={(...args) => { openedDiagnostics.push(args) }}
        onDialogOpenChange={() => { openChanges += 1 }}
      />,
    )
    await waitFor(() => expect(view.getByRole('button', { name: 'TypeScript 1' })).toBeDefined())
    const trigger = view.getByRole('button', { name: 'TypeScript 1' })
    fireEvent.click(trigger)
    const dialog = view.getByRole('dialog', { name: 'TypeScript' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.textContent).toContain('1 TypeScript error')
    await waitFor(() => expect(dialog.getAttribute('aria-busy')).toBe('false'))
    fireEvent.click(view.getByRole('button', { name: /src\/app\.ts:4:2/ }))
    expect(openedDiagnostics).toEqual([['src/app.ts', 4, 2]])
    await waitFor(() => expect(view.queryByRole('dialog')).toBeNull())
    expect(openChanges).toBeGreaterThan(0)
  })

  test('closes with Escape and returns focus to the TypeScript status button', async () => {
    const view = render(
      <EnvironmentStatusBar
        api={fakeApi()}
        sessionId="session-1"
        root="/workspace"
        t={t}
        checkSignal={0}
        environmentSignal={0}
        onOpenDiagnostic={() => {}}
      />,
    )
    await waitFor(() => expect(view.getByRole('button', { name: 'TypeScript 1' })).toBeDefined())
    const trigger = view.getByRole('button', { name: 'TypeScript 1' })
    fireEvent.click(trigger)
    const dialog = view.getByRole('dialog', { name: 'TypeScript' })
    await waitFor(() => expect(dialog.getAttribute('aria-busy')).toBe('false'))
    expect(document.activeElement).toBe(dialog)
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(view.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })
})
