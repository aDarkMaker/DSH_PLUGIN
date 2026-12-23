import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'PointerEvent']) {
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
const { TabMenu } = await import('../src/client/TabMenu.tsx')
import type { TabMenuCommand } from '../src/client/TabMenu.tsx'

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const t = (key: string): string => key

describe('IDE tab context menu', () => {
  test('offers close-others/left/right/all and dispatches the chosen command for the clicked tab', async () => {
    const commands: TabMenuCommand[] = []
    let closes = 0
    const view = render(
      <TabMenu
        menu={{ x: 120, y: 80, path: 'c.ts', tabs: ['a.ts', 'b.ts', 'c.ts', 'd.ts'] }}
        t={t}
        onClose={() => { closes += 1 }}
        onCommand={command => { commands.push(command) }}
      />,
    )
    for (const key of ['closeTab', 'closeOthers', 'closeLeft', 'closeRight', 'closeAll', 'copyPath', 'copyRelativePath', 'revealInFinder']) {
      expect(view.getByRole('menuitem', { name: key })).toBeDefined()
    }
    await waitFor(() => expect(view.getByRole('menuitem', { name: 'closeTab' })).toBe(document.activeElement))
    fireEvent.click(view.getByRole('menuitem', { name: 'closeRight' }))
    expect(closes).toBe(1)
    expect(commands).toEqual(['closeRight'])
  })

  test('disables close variants that have no target tabs', async () => {
    const view = render(
      <TabMenu
        menu={{ x: 120, y: 80, path: 'only.ts', tabs: ['only.ts'] }}
        t={t}
        onClose={() => {}}
        onCommand={() => {}}
      />,
    )
    await waitFor(() => expect(view.getByRole('menuitem', { name: 'closeTab' })).toBeDefined())
    expect((view.getByRole('menuitem', { name: 'closeOthers' }) as HTMLButtonElement).disabled).toBe(true)
    expect((view.getByRole('menuitem', { name: 'closeLeft' }) as HTMLButtonElement).disabled).toBe(true)
    expect((view.getByRole('menuitem', { name: 'closeRight' }) as HTMLButtonElement).disabled).toBe(true)
    expect((view.getByRole('menuitem', { name: 'closeTab' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
