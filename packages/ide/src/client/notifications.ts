export type NoticeTone = 'info' | 'error'

export interface IdeNotice {
  readonly id: number
  readonly key: string
  readonly message: string
  readonly tone: NoticeTone
}

export const NOTIFICATION_SETTINGS_STORAGE_KEY = 'gps-ide.notification-settings.v1'
export const NOTICE_DURATIONS = [3000, 5000, 10000] as const
export type NoticeDuration = (typeof NOTICE_DURATIONS)[number]

export interface NotificationSettings {
  readonly autoDismissMs: NoticeDuration
  readonly mutedKeys: readonly string[]
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  autoDismissMs: 5000,
  mutedKeys: [],
}

export function parseNotificationSettings(raw: string | null): NotificationSettings {
  if (raw === null) return DEFAULT_NOTIFICATION_SETTINGS
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return DEFAULT_NOTIFICATION_SETTINGS
    const candidate = value as { autoDismissMs?: unknown; mutedKeys?: unknown }
    const autoDismissMs = NOTICE_DURATIONS.includes(candidate.autoDismissMs as NoticeDuration)
      ? candidate.autoDismissMs as NoticeDuration
      : DEFAULT_NOTIFICATION_SETTINGS.autoDismissMs
    const mutedKeys = Array.isArray(candidate.mutedKeys)
      ? [...new Set(candidate.mutedKeys.filter((key): key is string => typeof key === 'string' && key !== ''))].slice(0, 100)
      : DEFAULT_NOTIFICATION_SETTINGS.mutedKeys
    return { autoDismissMs, mutedKeys }
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS
  }
}

export function muteNotice(settings: NotificationSettings, key: string): NotificationSettings {
  if (settings.mutedKeys.includes(key)) return settings
  return { ...settings, mutedKeys: [...settings.mutedKeys, key].slice(-100) }
}

export function restoreMutedNotices(settings: NotificationSettings): NotificationSettings {
  return settings.mutedKeys.length === 0 ? settings : { ...settings, mutedKeys: [] }
}
