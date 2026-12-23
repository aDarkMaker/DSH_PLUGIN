import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'
import type { JSX } from 'react'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event']) {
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
const { act, cleanup, render, waitFor } = rtl
const { useNativeFullscreen } = await import('../src/client/native-window-state.ts')

interface DesktopWindowBridge {
  isFullscreen(): Promise<boolean>
  onFullscreenChange(listener: (fullscreen: boolean) => void): () => void
}

const desktopWindow = window as unknown as { __gpsIdeDesktopWindow?: DesktopWindowBridge }

afterEach(() => {
  cleanup()
  delete desktopWindow.__gpsIdeDesktopWindow
})

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

function Probe({ native }: { readonly native: boolean }): JSX.Element {
  const fullscreen = useNativeFullscreen(native)
  return <span data-native={String(native)} data-fullscreen={String(fullscreen)} />
}

describe('IDE native window fullscreen state', () => {
  test('reads main-process fullscreen state and follows later native window events', async () => {
    let listener: ((fullscreen: boolean) => void) | undefined
    let offCalls = 0
    let currentFullscreen = true
    desktopWindow.__gpsIdeDesktopWindow = {
      isFullscreen: async () => currentFullscreen,
      onFullscreenChange: callback => {
        listener = callback
        return () => { offCalls += 1 }
      },
    }
    const view = render(<Probe native />)
    await waitFor(() => {
      expect(view.container.firstChild?.getAttribute('data-fullscreen')).toBe('true')
    })
    currentFullscreen = false
    await act(async () => { window.dispatchEvent(new window.Event('resize')) })
    await waitFor(() => {
      expect(view.container.firstChild?.getAttribute('data-fullscreen')).toBe('false')
    })
    await act(async () => { listener?.(true) })
    expect(view.container.firstChild?.getAttribute('data-fullscreen')).toBe('true')
    await act(async () => { listener?.(false) })
    expect(view.container.firstChild?.getAttribute('data-fullscreen')).toBe('false')
    view.unmount()
    expect(offCalls).toBe(1)
  })

  test('does not subscribe in a non-native window', () => {
    let calls = 0
    desktopWindow.__gpsIdeDesktopWindow = {
      isFullscreen: async () => { calls += 1; return true },
      onFullscreenChange: () => { calls += 1; return () => {} },
    }
    const view = render(<Probe native={false} />)
    expect(view.container.firstChild?.getAttribute('data-fullscreen')).toBe('false')
    expect(calls).toBe(0)
  })
})
