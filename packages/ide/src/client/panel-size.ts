export const PANEL_HEIGHT_STORAGE_KEY = 'dsh.ide.panel.height'
export const PANEL_MIN_HEIGHT = 160
export const PANEL_MAX_HEIGHT = 720
export const PANEL_RESERVED_HEIGHT = 260

export function panelMaxHeight(viewportHeight: number): number {
  if (!Number.isFinite(viewportHeight)) return PANEL_MAX_HEIGHT
  return Math.max(PANEL_MIN_HEIGHT, Math.min(PANEL_MAX_HEIGHT, Math.floor(viewportHeight - PANEL_RESERVED_HEIGHT)))
}

export function defaultPanelHeight(viewportHeight: number): number {
  return Math.max(PANEL_MIN_HEIGHT, Math.min(360, Math.round(viewportHeight * 0.42), panelMaxHeight(viewportHeight)))
}

export function clampPanelHeight(value: number, viewportHeight: number): number {
  if (!Number.isFinite(value)) return defaultPanelHeight(viewportHeight)
  return Math.max(PANEL_MIN_HEIGHT, Math.min(panelMaxHeight(viewportHeight), Math.round(value)))
}
