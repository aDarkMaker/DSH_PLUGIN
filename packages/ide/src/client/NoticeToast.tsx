import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactElement } from 'react'
import {
  muteNotice, NOTICE_DURATIONS, restoreMutedNotices, type IdeNotice, type NotificationSettings, type NoticeDuration,
} from './notifications.ts'

type Translate = (key: string) => string

const DURATION_KEYS: Readonly<Record<NoticeDuration, string>> = {
  3000: 'autoHide3s',
  5000: 'autoHide5s',
  10000: 'autoHide10s',
}

function GearIcon(): ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6.8 1.8h2.4l.4 1.6c.4.2.8.4 1.2.7l1.6-.5 1.2 2.1-1.2 1.1v1.4l1.2 1.1-1.2 2.1-1.6-.5c-.4.3-.8.5-1.2.7l-.4 1.6H6.8l-.4-1.6c-.4-.2-.8-.4-1.2-.7l-1.6.5-1.2-2.1 1.2-1.1V6.8L2.4 5.7l1.2-2.1 1.6.5c.4-.3.8-.5 1.2-.7l.4-1.6Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="8" cy="7.6" r="1.8" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

export interface NoticeToastProps {
  readonly notice: IdeNotice
  readonly settings: NotificationSettings
  readonly t: Translate
  readonly onDismiss: () => void
  readonly onSettingsChange: (settings: NotificationSettings) => void
}

export function NoticeToast({ notice, settings, t, onDismiss, onSettingsChange }: NoticeToastProps): ReactElement {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pointerInside, setPointerInside] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const gearRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (settingsOpen) return
    if (pointerInside || focusWithin) return
    const timeout = window.setTimeout(onDismiss, settings.autoDismissMs)
    return () => window.clearTimeout(timeout)
  }, [focusWithin, onDismiss, pointerInside, settings.autoDismissMs, settingsOpen])

  useEffect(() => {
    if (!settingsOpen) return
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target) === true) return
      setSettingsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [settingsOpen])

  const closeSettings = (): void => {
    setSettingsOpen(false)
    gearRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    if (settingsOpen) closeSettings()
    else onDismiss()
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
    setFocusWithin(false)
  }

  return (
    <div
      ref={rootRef}
      className={`gps-ide-toast is-${notice.tone}${settingsOpen ? ' has-menu' : ''}`}
      role={notice.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPointerInside(true)}
      onPointerLeave={() => setPointerInside(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <span className="gps-ide-toastText">{notice.message}</span>
      <div className="gps-ide-toastActions">
        <button
          ref={gearRef}
          type="button"
          className="gps-ide-toastAction"
          aria-label={t('noticeSettings')}
          title={t('noticeSettings')}
          aria-haspopup="menu"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen(open => !open)}
        >
          <GearIcon />
        </button>
        <button
          type="button"
          className="gps-ide-toastAction"
          aria-label={t('closeNotice')}
          title={t('closeNotice')}
          onClick={onDismiss}
        >
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="m3.5 3.5 7 7m0-7-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {settingsOpen && (
        <div className="gps-ide-toastMenu" role="menu" aria-label={t('noticeSettings')}>
          <button
            type="button"
            role="menuitem"
            className="gps-ide-toastMenuItem"
            onClick={() => {
              onSettingsChange(muteNotice(settings, notice.key))
              onDismiss()
            }}
          >{t('dontShowNoticeAgain')}</button>
          <div className="gps-ide-toastMenuLabel">{t('autoHide')}</div>
          <div className="gps-ide-toastDurations" role="group" aria-label={t('autoHide')}>
            {NOTICE_DURATIONS.map(duration => (
              <button
                key={duration}
                type="button"
                className="gps-ide-toastDuration"
                aria-pressed={settings.autoDismissMs === duration}
                onClick={() => onSettingsChange({ ...settings, autoDismissMs: duration })}
              >{t(DURATION_KEYS[duration])}</button>
            ))}
          </div>
          <button
            type="button"
            role="menuitem"
            className="gps-ide-toastMenuItem"
            disabled={settings.mutedKeys.length === 0}
            onClick={() => onSettingsChange(restoreMutedNotices(settings))}
          >{t('restoreHiddenNotices')}</button>
        </div>
      )}
    </div>
  )
}
