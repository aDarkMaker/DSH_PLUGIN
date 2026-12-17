export type GitTab = 'changes' | 'branches' | 'graph'

export interface GitDockPreferences {
  readonly collapsed: boolean
  readonly height: number
  readonly tab: GitTab
}

export interface PreferenceStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const PREFERENCES_KEY = 'dsh.gitWorkflow.preferences'
export const MIN_DOCK_HEIGHT = 120
export const MAX_DOCK_HEIGHT = 420
export const DEFAULT_DOCK_PREFERENCES: GitDockPreferences = {
  collapsed: false,
  height: 260,
  tab: 'changes',
}

export function clampDockHeight(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DOCK_PREFERENCES.height
  return Math.round(Math.min(MAX_DOCK_HEIGHT, Math.max(MIN_DOCK_HEIGHT, value)))
}

export function isGitTab(value: unknown): value is GitTab {
  return value === 'changes' || value === 'branches' || value === 'graph'
}

export function readPreferences(storage?: PreferenceStorage): GitDockPreferences {
  if (storage === undefined) return DEFAULT_DOCK_PREFERENCES
  try {
    const raw = storage.getItem(PREFERENCES_KEY)
    if (raw === null) return DEFAULT_DOCK_PREFERENCES
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_DOCK_PREFERENCES
    const value = parsed as Partial<Record<keyof GitDockPreferences, unknown>>
    return {
      collapsed: value.collapsed === true,
      height: typeof value.height === 'number' ? clampDockHeight(value.height) : DEFAULT_DOCK_PREFERENCES.height,
      tab: isGitTab(value.tab) ? value.tab : DEFAULT_DOCK_PREFERENCES.tab,
    }
  } catch {
    return DEFAULT_DOCK_PREFERENCES
  }
}

export function writePreferences(storage: PreferenceStorage | undefined, preferences: GitDockPreferences): void {
  if (storage === undefined) return
  try {
    storage.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
  } catch {
    // Private or disabled storage keeps the in-memory panel working.
  }
}

export function browserStorage(): PreferenceStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
