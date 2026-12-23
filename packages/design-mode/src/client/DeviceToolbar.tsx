import { useEffect, useState, type ReactNode } from 'react'
import { DEVICE_PRESETS, type DeviceViewport } from './devices.ts'
import type { Translate } from './locales.ts'
import { ModeGlyph } from './design-surface-helpers.tsx'


export function DeviceToolbar({
  t, device, viewport, disabled, onChange,
}: {
  readonly t: Translate
  readonly device: DeviceViewport | null
  readonly viewport: { readonly width: number; readonly height: number }
  readonly disabled: boolean
  readonly onChange: (next: DeviceViewport | null) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [widthDraft, setWidthDraft] = useState(device === null ? '' : String(device.width))
  const [heightDraft, setHeightDraft] = useState(device === null ? '' : String(device.height))

  useEffect(() => {
    setWidthDraft(device === null ? '' : String(device.width))
    setHeightDraft(device === null ? '' : String(device.height))
  }, [device?.width, device?.height])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const applyDraft = (): void => {
    const width = Number(widthDraft)
    const height = Number(heightDraft)
    if (Number.isFinite(width) && Number.isFinite(height) && width >= 120 && height >= 120 && width <= 4000 && height <= 4000) {
      onChange({ width: Math.round(width), height: Math.round(height) })
      setOpen(false)
    } else {
      setWidthDraft(device === null ? '' : String(device.width))
      setHeightDraft(device === null ? '' : String(device.height))
    }
  }

  const rotate = (): void => {
    if (device === null) return
    onChange({ width: device.height, height: device.width })
    setOpen(false)
  }

  const select = (next: DeviceViewport | null): void => {
    onChange(next)
    setOpen(false)
  }

  return (
    <div className="dm-device">
      <button type="button" className="dm-btn dm-iconBtn dm-deviceToggle" disabled={disabled} aria-expanded={open}
        aria-label={device === null ? t('device.button') : `${t('device.button')} ${device.width}×${device.height}`}
        title={device === null ? t('device.button') : `${device.width} × ${device.height}`}
        onClick={() => { setOpen(value => !value) }}>
        <ModeGlyph name="device" />
      </button>
      {open ? (
        <div className="dm-devicePanel" role="group" aria-label={t('device.label')}>
          <button type="button" className="dm-deviceRow" aria-pressed={device === null} onClick={() => { select(null) }}>
            <span>{t('device.responsive')}</span>
            <span className="dm-deviceDims">{Math.round(viewport.width)}×{Math.round(viewport.height)}</span>
          </button>
          {DEVICE_PRESETS.map(preset => (
            <button key={preset.id} type="button" className="dm-deviceRow"
              aria-pressed={device !== null && device.width === preset.width && device.height === preset.height}
              onClick={() => { select({ width: preset.width, height: preset.height }) }}>
              <span>{preset.label}</span>
              <span className="dm-deviceDims">{preset.width}×{preset.height}</span>
            </button>
          ))}
          <div className="dm-deviceCustom">
            <input type="number" inputMode="numeric" className="dm-deviceInput" aria-label={t('device.width')}
              value={widthDraft} onChange={event => { setWidthDraft(event.currentTarget.value) }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyDraft() } }} />
            <span className="dm-deviceTimes">×</span>
            <input type="number" inputMode="numeric" className="dm-deviceInput" aria-label={t('device.height')}
              value={heightDraft} onChange={event => { setHeightDraft(event.currentTarget.value) }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyDraft() } }} />
            <button type="button" className="dm-btn dm-iconBtn" aria-label={t('device.apply')} title={t('device.apply')} onClick={applyDraft}><ModeGlyph name="check" /></button>
            <button type="button" className="dm-btn dm-iconBtn" aria-label={t('device.rotate')} title={t('device.rotate')} disabled={device === null} onClick={rotate}><ModeGlyph name="rotate" /></button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
