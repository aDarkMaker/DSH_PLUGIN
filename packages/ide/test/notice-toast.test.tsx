import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'PointerEvent', 'KeyboardEvent', 'MouseEvent', 'MutationObserver', 'getComputedStyle']) {
  saved[key] = globals[key]
  try {
    globals[key] = key === 'window' ? window : key === 'document' ? window.document : (window as unknown as Record<string, unknown>)[key]
  } catch {}
}
const rtl = await import('@testing-library/react')
const { act, cleanup, fireEvent, render } = rtl
const { NoticeToast } = await import('../src/client/NoticeToast.tsx')
const { DEFAULT_NOTIFICATION_SETTINGS, parseNotificationSettings } = await import('../src/client/notifications.ts')

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const t = (key: string): string => key
const notice = { id: 1, key: 'copied', message: 'Copied', tone: 'info' as const }

describe('IDE notice toast', () => {
  test('dismisses from the close button and lets the settings menu mute the notice', () => {
    let dismissed = 0
    const received: unknown[] = []
    const view = render(
      <NoticeToast
        notice={notice}
        settings={DEFAULT_NOTIFICATION_SETTINGS}
        t={t}
        onDismiss={() => { dismissed += 1 }}
        onSettingsChange={settings => { received.push(settings) }}
      />,
    )
    fireEvent.click(view.getByLabelText('closeNotice'))
    expect(dismissed).toBe(1)
    fireEvent.click(view.getByLabelText('noticeSettings'))
    expect(view.getByRole('menu')).toBeDefined()
    fireEvent.click(view.getByText('dontShowNoticeAgain'))
    expect(dismissed).toBe(2)
    expect(received.at(-1)).toEqual({ autoDismissMs: 5000, mutedKeys: ['copied'] })
  })

  test('changes the auto-hide duration and restores hidden notices', () => {
    const received: unknown[] = []
    const view = render(
      <NoticeToast
        notice={notice}
        settings={{ autoDismissMs: 5000, mutedKeys: ['pathCopied'] }}
        t={t}
        onDismiss={() => {}}
        onSettingsChange={settings => { received.push(settings) }}
      />,
    )
    fireEvent.click(view.getByLabelText('noticeSettings'))
    fireEvent.click(view.getByText('autoHide10s'))
    expect(received.at(-1)).toEqual({ autoDismissMs: 10000, mutedKeys: ['pathCopied'] })
    fireEvent.click(view.getByText('restoreHiddenNotices'))
    expect(received.at(-1)).toEqual({ autoDismissMs: 5000, mutedKeys: [] })
  })

  test('schedules automatic dismissal and clears the timer on unmount', () => {
    const scheduled: { timeout: number; callback: () => void; cleared: boolean }[] = []
    const originalSetTimeout = window.setTimeout
    const originalClearTimeout = window.clearTimeout
    window.setTimeout = ((callback: () => void, timeout?: number) => {
      const entry = { timeout: timeout ?? 0, callback, cleared: false }
      scheduled.push(entry)
      return scheduled.length as unknown as number
    }) as typeof window.setTimeout
    window.clearTimeout = ((handle: number) => {
      const entry = scheduled[(handle as unknown as number) - 1]
      if (entry !== undefined) entry.cleared = true
    }) as typeof window.clearTimeout
    let dismissed = 0
    const view = render(
      <NoticeToast
        notice={notice}
        settings={parseNotificationSettings('{"autoDismissMs":5000,"mutedKeys":[]}')}
        t={t}
        onDismiss={() => { dismissed += 1 }}
        onSettingsChange={() => {}}
      />,
    )
    const timer = scheduled.find(entry => entry.timeout === 5000)
    expect(timer).toBeDefined()
    act(() => { timer?.callback() })
    expect(dismissed).toBe(1)
    view.unmount()
    expect(timer?.cleared).toBe(true)
    window.setTimeout = originalSetTimeout
    window.clearTimeout = originalClearTimeout
  })
})
