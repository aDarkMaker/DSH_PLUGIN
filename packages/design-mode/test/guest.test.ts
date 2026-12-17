import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'
import { designProbeSource, PROBE_GLOBAL } from '../src/client/guest.ts'

interface Probe {
  describeAt(x: number, y: number): Record<string, any> | null
  parent(ref: string): Record<string, any> | null
  child(ref: string, x: number, y: number): Record<string, any> | null
  area(x: number, y: number, width: number, height: number): Record<string, any>[]
  applyStyle(ref: string, property: string, value: string): boolean
  resetStyles(ref: string): boolean
  applyText(ref: string, value: string): boolean
  viewport(): { width: number; height: number; dpr: number }
}

let window: Window
let button: HTMLElement
let heading: HTMLElement
let probe: Probe
let saved: Record<string, unknown>

beforeAll(async () => {
  window = new Window({ url: 'http://localhost:3000' })
  window.document.body.innerHTML = [
    '<main id="app"><section class="card">',
    '<h2 id="title" class="heading">Dashboard</h2>',
    '<button id="save" class="primary large" type="button" aria-label="Save changes">Save changes</button>',
    '</section></main>',
  ].join('')
  button = window.document.getElementById('save')!
  heading = window.document.getElementById('title')!
  const rect = (x: number, y: number, width: number, height: number) => () => ({ x, y, width, height, top: y, left: x, right: x + width, bottom: y + height })
  button.getBoundingClientRect = rect(10, 20, 80, 30)
  heading.getBoundingClientRect = rect(10, 60, 200, 24)
  ;(window.document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint = (x, y) => {
    if (x >= 10 && x <= 90 && y >= 20 && y <= 50) return button
    if (x >= 10 && x <= 210 && y >= 60 && y <= 84) return heading
    return window.document.body
  }
  const globals = globalThis as unknown as Record<string, unknown>
  saved = { window: globals.window, document: globals.document, NodeFilter: globals.NodeFilter, CSS: globals.CSS, getComputedStyle: globals.getComputedStyle, HTMLElement: globals.HTMLElement }
  globals.window = window
  globals.document = window.document
  globals.NodeFilter = window.NodeFilter
  globals.CSS = window.CSS
  globals.HTMLElement = window.HTMLElement
  globals.getComputedStyle = window.getComputedStyle.bind(window)
  new Function(designProbeSource())()
  probe = (window as unknown as Record<string, unknown>)[PROBE_GLOBAL] as Probe
})

afterAll(async () => {
  const globals = globalThis as unknown as Record<string, unknown>
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

describe('design probe guest script', () => {
  test('describes the pointed element with selector, xpath, text, rect and styles', () => {
    const info = probe.describeAt(20, 30)
    expect(info).not.toBeNull()
    expect(info).toMatchObject({
      tag: 'button',
      id: 'save',
      classes: ['primary', 'large'],
      selector: 'button#save',
      xpath: '/html[1]/body[1]/main[1]/section[1]/button[1]',
      text: 'Save changes',
      attributes: { type: 'button', 'aria-label': 'Save changes' },
      rect: { x: 10, y: 20, width: 80, height: 30 },
      editableText: true,
    })
    expect(info?.computed['font-size']).toBeTruthy()
    expect(Object.keys(info?.computed ?? {})).toHaveLength(6)
    expect(info?.ref).toMatch(/^el-/)
  })

  test('moves to the parent and the child under the pointer', () => {
    const info = probe.describeAt(20, 30)!
    const parent = probe.parent(info.ref)!
    expect(parent.tag).toBe('section')
    expect(parent.classes).toEqual(['card'])
    const child = probe.child(parent.ref, 20, 30)!
    expect(child.id).toBe('save')
  })

  test('applies and resets a CSS preview and edits text in place', () => {
    const info = probe.describeAt(20, 30)!
    expect(probe.applyStyle(info.ref, 'color', 'rgb(229, 72, 77)')).toBe(true)
    expect(button.style.color).toBe('rgb(229, 72, 77)')
    expect(probe.applyStyle(info.ref, 'position', 'fixed')).toBe(true)
    expect(probe.resetStyles(info.ref)).toBe(true)
    expect(button.style.color).toBe('')
    expect(button.style.position).toBe('')

    expect(probe.applyText(info.ref, 'Submit')).toBe(true)
    expect(button.textContent).toBe('Submit')
    expect(probe.applyStyle(info.ref, 'not-a-property', 'x')).toBe(false)
  })

  test('samples leaves inside an area and reports the viewport', () => {
    const area = probe.area(0, 0, 300, 120)
    expect(area.map(item => item.id)).toContain('save')
    expect(probe.viewport()).toEqual({ width: 1024, height: 768, dpr: 1 })
  })
})
