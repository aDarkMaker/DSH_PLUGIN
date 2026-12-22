import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'URL', 'Blob', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  saved[key] = globals[key]
  try {
    globals[key] = key === 'window'
      ? window
      : key === 'document'
        ? window.document
        : (window as unknown as Record<string, unknown>)[key]
  } catch {}
}
const { act, cleanup, fireEvent, render } = await import('@testing-library/react')
const { ImageViewer } = await import('../src/client/ImageViewer.tsx')

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const labels = {
  fit: 'Fit',
  actual: 'Actual size',
  loading: 'Loading image…',
  failed: 'Could not display this image.',
  retry: 'Retry',
  controls: 'Image zoom',
}

describe('image viewer', () => {
  test('shows local image dimensions and toggles between fit and actual size', async () => {
    const view = render(
      <ImageViewer
        name="logo.png"
        bytes={new Uint8Array([137, 80, 78, 71])}
        mime="image/png"
        labels={labels}
      />,
    )
    await act(async () => {})
    const image = view.getByRole('img', { name: 'logo.png' })
    Object.defineProperty(image, 'naturalWidth', { value: 640, configurable: true })
    Object.defineProperty(image, 'naturalHeight', { value: 480, configurable: true })
    fireEvent.load(image)
    expect(view.getByText('640 × 480')).toBeTruthy()
    expect(view.getByText('4 B')).toBeTruthy()

    const actual = view.getByRole('button', { name: 'Actual size' })
    expect(actual.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(actual)
    expect(actual.getAttribute('aria-pressed')).toBe('true')
    expect(view.container.querySelector('.dsh-image-viewer')?.className).toContain('is-actual')
  })
})
