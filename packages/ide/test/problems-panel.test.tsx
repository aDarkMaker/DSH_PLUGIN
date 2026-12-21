import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'MutationObserver', 'getComputedStyle']) {
  saved[key] = globals[key]
  try {
    globals[key] = key === 'window' ? window : key === 'document' ? window.document : (window as unknown as Record<string, unknown>)[key]
  } catch {}
}
const rtl = await import('@testing-library/react')
const { render, cleanup, fireEvent } = rtl
const { ProblemsPanel } = await import('../src/client/ProblemsPanel.tsx')

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const t = (key: string): string => key

describe('IDE Problems panel', () => {
  test('shows empty states for not-yet-run and clean checks', () => {
    const first = render(<ProblemsPanel problems={null} t={t} onOpenDiagnostic={() => {}} />)
    expect(first.container.textContent).toContain('typecheckNotRun')
    first.unmount()
    const second = render(
      <ProblemsPanel
        problems={{ state: 'ok', errors: 0, warnings: 0, diagnostics: [], durationMs: 3 }}
        t={t}
        onOpenDiagnostic={() => {}}
      />,
    )
    expect(second.container.textContent).toContain('noProblems')
  })

  test('renders diagnostics and opens the clicked file position', () => {
    const opened: unknown[] = []
    const view = render(
      <ProblemsPanel
        problems={{
          state: 'errors', errors: 2, warnings: 0, diagnostics: [
            { path: 'src/main.ts', line: 4, column: 2, code: 'TS2322', message: 'Bad type' },
            { path: 'src/app.ts', line: 9, column: 11, code: 'TS6133', message: 'Unused value' },
          ], durationMs: 5,
        }}
        t={t}
        onOpenDiagnostic={(...args) => { opened.push(args) }}
      />,
    )
    expect(view.container.textContent).toContain('TS2322 · Bad type')
    expect(view.container.textContent).toContain('TS6133 · Unused value')
    fireEvent.click(view.getByText('src/main.ts:4:2'))
    expect(opened).toEqual([['src/main.ts', 4, 2]])
  })
})
