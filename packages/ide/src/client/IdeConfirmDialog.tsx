import type { ReactElement } from 'react'
import { trapDialogFocus, type ConfirmDialogState, type DialogAction, type Translate } from './ide-page-model.ts'

interface IdeConfirmDialogProps {
  readonly dialog: ConfirmDialogState
  readonly busy: boolean
  readonly t: Translate
  readonly onClose: () => void
  readonly onRun: (action: DialogAction) => void
}

export function IdeConfirmDialog({ dialog, busy, t, onClose, onRun }: IdeConfirmDialogProps): ReactElement {
  return (
    <div
      className="gps-ide-dialogBackdrop"
      onMouseDown={event => { if (!busy && event.target === event.currentTarget) onClose() }}
    >
      <div
        className="gps-ide-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={dialog.title ?? t('confirm')}
        tabIndex={-1}
        onKeyDown={event => {
          trapDialogFocus(event)
          if (event.key === 'Escape' && !busy) {
            event.preventDefault()
            event.stopPropagation()
            onClose()
          }
        }}
      >
        {dialog.title !== undefined && <div className="gps-ide-dialogTitle">{dialog.title}</div>}
        <div className="gps-ide-dialogMessage">{dialog.message}</div>
        <div className="gps-ide-dialogActions">
          <button type="button" autoFocus disabled={busy} className="gps-ide-button" onClick={onClose}>{t('cancel')}</button>
          {dialog.actions.map(action => (
            <button
              key={action.label}
              type="button"
              disabled={busy}
              className={`gps-ide-button${action.tone === 'danger' ? ' is-danger' : action.tone === 'primary' ? ' is-primary' : ''}`}
              onClick={() => onRun(action)}
            >{action.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
