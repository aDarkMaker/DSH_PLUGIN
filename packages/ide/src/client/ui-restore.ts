export interface IdeUiRestore {
  readonly tabs: readonly string[]
  readonly active: string | null
  readonly expanded: readonly string[]
}

export function ideUiStorageKey(sessionId: string): string {
  return `gps-ide.session-ui.${sessionId}`
}

export function parseIdeUiRestore(raw: string | null): IdeUiRestore | null {
  if (raw === null) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const candidate = value as { tabs?: unknown; active?: unknown; expanded?: unknown }
    const paths = (value: unknown): string[] => Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string' && !item.includes('\0')).slice(0, 40)
      : []
    const tabs = [...new Set(paths(candidate.tabs))]
    const expanded = ['', ...[...new Set(paths(candidate.expanded))].filter(path => path !== '')]
    const active = typeof candidate.active === 'string' && tabs.includes(candidate.active) ? candidate.active : tabs[0] ?? null
    return { tabs, active, expanded }
  } catch {
    return null
  }
}
