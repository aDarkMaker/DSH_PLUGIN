import { describe, expect, test } from 'bun:test'
import { DesignChatMailbox } from '../src/client/chat.ts'
import {
  captureViewportImage, nativeCaptureMatchesViewport, nativeCaptureRect,
} from '../src/client/capture.ts'
import { arrowHead, clampRect, markBounds, noteAnchor, noteBounds, padRect, rectFromPoints, unionRects } from '../src/client/geometry.ts'
import { buildDesignPrompt, elementLabel } from '../src/client/prompt.ts'
import type { DesignNote, ElementInfo, PageInfo } from '../src/client/protocol.ts'
import { normalizeUrl } from '../src/client/url.ts'

const element: ElementInfo = {
  ref: 'el-1',
  tag: 'button',
  id: 'save',
  classes: ['primary', 'large'],
  attributes: { type: 'button', 'aria-label': 'Save changes' },
  selector: 'button#save.primary',
  xpath: '/html[1]/body[1]/button[1]',
  ancestors: ['div.toolbar', 'section.card'],
  text: 'Save changes',
  rect: { x: 120, y: 80, width: 96, height: 36 },
  computed: {
    color: 'rgb(255, 255, 255)',
    'background-color': 'rgb(16, 24, 40)',
    'font-size': '14px',
    'font-family': 'Inter, sans-serif',
    display: 'inline-flex',
    position: 'static',
  },
  styles: { 'border-radius': '8px', padding: '8px 16px' },
  inspectorStyles: { 'background-color': 'rgb(16, 24, 40)', 'font-size': '14px' },
  component: { framework: 'react', name: 'SaveButton', stack: ['SaveButton', 'Toolbar', 'App'], props: { variant: 'primary' } },
  designTokens: { '--color-primary': 'rgb(16, 24, 40)' },
  editableText: true,
}

const page: PageInfo = {
  url: 'http://localhost:3000/dashboard',
  title: 'Dashboard',
  viewport: { width: 1280, height: 800, dpr: 2 },
}

function note(overrides: Partial<DesignNote> = {}): DesignNote {
  return {
    id: 'note-1',
    targets: [element],
    marks: [{ id: 'mark-1', kind: 'shape', shape: 'arrow', from: { x: 20, y: 30 }, to: { x: 80, y: 10 } }],
    area: undefined,
    text: 'Make this button use the accent color.',
    cssEdits: [],
    textEdits: [],
    anchor: noteAnchor(element.rect),
    ...overrides,
  }
}

describe('design geometry', () => {
  test('normalizes drag rectangles with axis lock and centre growth', () => {
    expect(rectFromPoints({ x: 10, y: 20 }, { x: 30, y: 5 })).toEqual({ x: 10, y: 5, width: 20, height: 15 })
    expect(rectFromPoints({ x: 0, y: 0 }, { x: 20, y: 8 }, { lockAxis: true })).toEqual({ x: 0, y: 0, width: 20, height: 0 })
    expect(rectFromPoints({ x: 50, y: 50 }, { x: 60, y: 45 }, { fromCenter: true })).toEqual({ x: 40, y: 45, width: 20, height: 10 })
  })

  test('unions, pads and clamps note bounds', () => {
    expect(unionRects([{ x: 10, y: 20, width: 10, height: 5 }, { x: 0, y: 25, width: 4, height: 20 }])).toEqual({ x: 0, y: 20, width: 20, height: 25 })
    expect(unionRects([])).toBeNull()
    expect(padRect({ x: 10, y: 10, width: 20, height: 20 }, 5)).toEqual({ x: 5, y: 5, width: 30, height: 30 })
    expect(clampRect({ x: -10, y: 90, width: 40, height: 40 }, 100, 100)).toEqual({ x: 0, y: 90, width: 30, height: 10 })
  })

  test('computes bounds for freehand and shape marks', () => {
    expect(markBounds({ id: 'm', kind: 'draw', points: [{ x: 2, y: 3 }, { x: 8, y: 1 }] })).toEqual({ x: 2, y: 1, width: 6, height: 2 })
    const noteValue = note()
    expect(noteBounds(noteValue)).toEqual(unionRects([element.rect, { x: 20, y: 10, width: 60, height: 20 }]))
    expect(arrowHead({ x: 0, y: 0 }, { x: 10, y: 0 }, 4)[1]).toEqual({ x: 10, y: 0 })
  })
})

describe('design prompt', () => {
  test('includes the documented element context, screenshot and instruction', () => {
    const text = buildDesignPrompt([note()], page)
    expect(text).toContain('Running page: http://localhost:3000/dashboard (\"Dashboard\")')
    expect(text).toContain('Viewport: 1280 x 800 CSS px, device pixel ratio 2.')
    expect(text).toContain('Instruction: Make this button use the accent color.')
    expect(text).toContain('<button#save.primary.large>')
    expect(text).toContain('selector: button#save.primary')
    expect(text).toContain('xpath: /html[1]/body[1]/button[1]')
    expect(text).toContain('attributes: type=\"button\"; aria-label=\"Save changes\"')
    expect(text).toContain('computed styles: color: rgb(255, 255, 255); background-color: rgb(16, 24, 40); font-size: 14px')
    expect(text).toContain('font-family: Inter, sans-serif; display: inline-flex; position: static')
    expect(text).toContain('border-radius: 8px; padding: 8px 16px')
    expect(text).toContain('components: SaveButton <- Toolbar <- App (framework: react, nearest first)')
    expect(text).toContain('component props: variant=primary')
    expect(text).toContain('matching CSS variables: --color-primary: rgb(16, 24, 40)')
    expect(text).toContain('ancestors: div.toolbar <- section.card')
    expect(text).toContain('arrow from (20, 30) to (80, 10)')
    expect(text).toContain('Screenshot: attached for this note')
  })

  test('includes CSS edits, text edits, areas and multiple notes', () => {
    const edited = note({
      cssEdits: [{ ref: element.ref, target: '<button#save.primary>', property: 'background-color', before: 'rgb(16, 24, 40)', after: 'rgb(229, 72, 77)' }],
      textEdits: [{ ref: element.ref, target: '<button#save.primary>', before: 'Save changes', after: 'Submit' }],
    })
    const area = note({
      id: 'note-2',
      targets: [],
      marks: [],
      area: { x: 300, y: 200, width: 240, height: 120 },
      areaElements: [element],
      text: 'Tighten this card.',
    })
    const text = buildDesignPrompt([edited, area], page)
    expect(text).toContain('Notes in this request: 2. Apply every note.')
    expect(text).toContain('--- Design note 1 of 2 ---')
    expect(text).toContain('background-color: rgb(16, 24, 40) -> rgb(229, 72, 77) on <button#save.primary>')
    expect(text).toContain('\"Save changes\" -> \"Submit\" on <button#save.primary>')
    expect(text).toContain('Selected elements: none (area or freehand annotation only)')
    expect(text).toContain('Marked area: x=300 y=200 width=240 height=120 (viewport CSS px)')
    expect(text).toContain('Elements sampled inside the area: <button#save.primary.large> \"Save changes\"')
  })

  test('labels elements with their most useful identity', () => {
    expect(elementLabel(element)).toBe('button#save.primary.large')
    expect(elementLabel({ tag: 'div', id: '', classes: [] })).toBe('div')
  })
})

describe('design chat mailbox', () => {
  test('queues per session, notifies subscribers, and removes delivered requests', () => {
    const mailbox = new DesignChatMailbox()
    let calls = 0
    const off = mailbox.subscribe(() => { calls += 1 })
    const first = mailbox.enqueue('s1', { text: 'one', images: [], action: 'send' })
    const second = mailbox.enqueue('s1', { text: 'two', images: [], action: 'insert' })
    mailbox.enqueue('s2', { text: 'other', images: [], action: 'send' })
    expect(mailbox.forSession('s1').map(request => request.text)).toEqual(['one', 'two'])
    expect(mailbox.forSession('s2')).toHaveLength(1)

    const snapshot = mailbox.forSession('s1')
    mailbox.remove('s1', first.id)
    expect(mailbox.forSession('s1').map(request => request.text)).toEqual(['two'])
    expect(snapshot).toHaveLength(2)
    mailbox.remove('s1', second.id)
    expect(mailbox.forSession('s1')).toEqual([])
    expect(calls).toBe(5)
    off()
  })
})

describe('design address parsing', () => {
  test('normalizes dev server shortcuts to http loopback and public hosts to https', () => {
    expect(normalizeUrl('localhost:3000', 'http://127.0.0.1:63461')).toBe('http://localhost:3000/')
    expect(normalizeUrl('127.0.0.1:5173/app', 'http://127.0.0.1:63461')).toBe('http://127.0.0.1:5173/app')
    expect(normalizeUrl('example.com', 'http://127.0.0.1:63461')).toBe('https://example.com/')
    expect(normalizeUrl('https://example.com/a?b=1', 'http://127.0.0.1:63461')).toBe('https://example.com/a?b=1')
  })

  test('rejects non-web schemes, credentials and the DSH application origin', () => {
    expect(normalizeUrl('', 'http://127.0.0.1:63461')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)', 'http://127.0.0.1:63461')).toBeNull()
    expect(normalizeUrl('file:///tmp/a.html', 'http://127.0.0.1:63461')).toBeNull()
    expect(normalizeUrl('https://u:p@example.com', 'http://127.0.0.1:63461')).toBeNull()
    expect(normalizeUrl('http://127.0.0.1:63461/', 'http://127.0.0.1:63461')).toBeNull()
  })
})

describe('design screenshot capture', () => {
  const viewport = { width: 393, height: 852, dpr: 2 }
  const nativeUrl = `data:image/png;base64,${'A'.repeat(120)}`

  test('captures the visible webview viewport before using the DOM renderer', async () => {
    const rects: unknown[] = []
    let domCalls = 0
    const result = await captureViewportImage({
      viewport,
      captureNative: async rect => {
        rects.push(rect)
        return {
          getSize: () => ({ width: 786, height: 1704 }),
          toDataURL: () => nativeUrl,
        }
      },
      captureDom: async () => {
        domCalls += 1
        return 'data:image/png;base64,dom'
      },
    })
    expect(rects).toEqual([{ x: 0, y: 0, width: 393, height: 852 }])
    expect(result).toEqual({ dataUrl: nativeUrl, source: 'native' })
    expect(domCalls).toBe(0)
  })

  test('rejects partial native captures and falls back instead of showing the wrong region', async () => {
    const partial = { getSize: () => ({ width: 786, height: 1104 }), toDataURL: () => nativeUrl }
    expect(nativeCaptureMatchesViewport(partial, viewport)).toBe(false)
    expect(nativeCaptureMatchesViewport({ getSize: () => ({ width: 786, height: 1704 }), toDataURL: () => nativeUrl }, viewport)).toBe(true)
    expect(nativeCaptureRect({ width: 393.4, height: 852.2 })).toEqual({ x: 0, y: 0, width: 393, height: 852 })

    const result = await captureViewportImage({
      viewport,
      captureNative: async () => partial,
      captureDom: async () => 'data:image/png;base64,dom',
    })
    expect(result).toEqual({ dataUrl: 'data:image/png;base64,dom', source: 'dom' })
  })

  test('times out a stalled native capture and still returns the DOM fallback', async () => {
    const result = await captureViewportImage({
      viewport,
      timeoutMs: 5,
      captureNative: () => new Promise(() => {}),
      captureDom: async () => 'data:image/png;base64,dom',
    })
    expect(result.source).toBe('dom')
  })
})
