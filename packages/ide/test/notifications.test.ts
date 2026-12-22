import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_NOTIFICATION_SETTINGS, muteNotice, parseNotificationSettings, restoreMutedNotices,
} from '../src/client/notifications.ts'

describe('IDE notification settings', () => {
  test('falls back to safe defaults for absent or malformed storage', () => {
    expect(parseNotificationSettings(null)).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
    expect(parseNotificationSettings('{')).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
    expect(parseNotificationSettings(JSON.stringify({ autoDismissMs: 9999, mutedKeys: 'copied' }))).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
  })

  test('keeps valid durations and unique string mute keys only', () => {
    const parsed = parseNotificationSettings(JSON.stringify({
      autoDismissMs: 10000,
      mutedKeys: ['copied', 4, '', 'copied', 'pathCopied'],
    }))
    expect(parsed).toEqual({ autoDismissMs: 10000, mutedKeys: ['copied', 'pathCopied'] })
  })

  test('mutes once and restores all hidden notices', () => {
    const muted = muteNotice(DEFAULT_NOTIFICATION_SETTINGS, 'copied')
    expect(muted.mutedKeys).toEqual(['copied'])
    expect(muteNotice(muted, 'copied')).toBe(muted)
    expect(restoreMutedNotices(muted)).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
    expect(restoreMutedNotices(DEFAULT_NOTIFICATION_SETTINGS)).toBe(DEFAULT_NOTIFICATION_SETTINGS)
  })
})
