import { describe, expect, test } from 'bun:test'
import {
  PANEL_MIN_HEIGHT, clampPanelHeight, defaultPanelHeight, panelMaxHeight,
} from '../src/client/panel-size.ts'

describe('IDE bottom panel sizing', () => {
  test('starts at the reference height and grows well past it with the viewport', () => {
    expect(defaultPanelHeight(820)).toBe(344)
    expect(panelMaxHeight(820)).toBe(560)
    expect(panelMaxHeight(1080)).toBe(720)
  })

  test('clamps drag and keyboard heights to safe editor/panel bounds', () => {
    expect(clampPanelHeight(10, 820)).toBe(PANEL_MIN_HEIGHT)
    expect(clampPanelHeight(700, 820)).toBe(560)
    expect(clampPanelHeight(Number.NaN, 820)).toBe(344)
    expect(panelMaxHeight(300)).toBe(PANEL_MIN_HEIGHT)
    expect(defaultPanelHeight(300)).toBe(PANEL_MIN_HEIGHT)
  })
})
