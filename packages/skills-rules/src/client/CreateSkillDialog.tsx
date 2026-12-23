import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { isSkillName, type CreateSkillRequest, type SkillScope, type SkillsRulesView } from '../types.ts'
import type { SkillsRulesApi } from './api.ts'
import { errorMessage } from './api.ts'
import { fill, joinPath, locationOf, type Translate } from './skills-rules-page-shared.tsx'

export function CreateSkillDialog({ api, view, scope, workspaceId, t, onClose, onCreated }: {
  readonly api: SkillsRulesApi
  readonly view: SkillsRulesView
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onClose: () => void
  readonly onCreated: (id: string) => Promise<void>
}): ReactNode {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [whenToUse, setWhenToUse] = useState('')
  const [userInvocable, setUserInvocable] = useState(true)
  const [modelInvocable, setModelInvocable] = useState(true)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const rootPath = view.sources.find(source => source.key === (scope === 'project' ? 'project-dsh' : 'user-dsh'))?.path ?? ''
  const target = joinPath(rootPath, name.trim() || '…', 'SKILL.md')

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return
    const trimmedName = name.trim()
    if (!isSkillName(trimmedName)) {
      setError(t('skills.name.invalid'))
      return
    }
    if (description.trim() === '') {
      setError(t('skills.description.required'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const request: CreateSkillRequest = {
        ...locationOf({ scope, workspaceId }),
        name: trimmedName,
        description,
        whenToUse,
        userInvocable,
        modelInvocable,
        body,
      }
      const result = await api.createSkill(request)
      await onCreated(result.id)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div
      className="sr-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <form className="sr-modal" role="dialog" aria-modal="true" aria-labelledby="sr-create-title" onSubmit={event => { void submit(event) }}>
        <div className="sr-modalHead">
          <h2 id="sr-create-title" className="sr-modalTitle">{t('skills.create.title')}</h2>
          <button type="button" className="sr-iconBtn" aria-label={t('actions.cancel')} disabled={busy} onClick={onClose}>×</button>
        </div>
        <p className="sr-target" title={target}>{fill(t('skills.create.target'), { path: target })}</p>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.name')}</span>
          <input
            className="sr-input"
            value={name}
            disabled={busy}
            autoFocus
            onChange={event => setName(event.target.value)}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.description')}</span>
          <input
            className="sr-input"
            value={description}
            disabled={busy}
            onChange={event => setDescription(event.target.value)}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.whenToUse')}</span>
          <input
            className="sr-input"
            value={whenToUse}
            disabled={busy}
            onChange={event => setWhenToUse(event.target.value)}
          />
        </label>
        <fieldset className="sr-fieldset">
          <legend className="sr-fieldLabel">{t('skills.flags')}</legend>
          <div className="sr-checks">
            <label className="sr-check">
              <input type="checkbox" checked={userInvocable} disabled={busy} onChange={event => setUserInvocable(event.target.checked)} />
              <span className="sr-checkTitle">{t('skills.userInvocable')}</span>
            </label>
            <label className="sr-check">
              <input type="checkbox" checked={modelInvocable} disabled={busy} onChange={event => setModelInvocable(event.target.checked)} />
              <span className="sr-checkTitle">{t('skills.modelInvocable')}</span>
            </label>
          </div>
        </fieldset>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.body')}</span>
          <textarea
            className="sr-textarea sr-modalTextarea"
            value={body}
            disabled={busy}
            rows={8}
            spellCheck={false}
            onChange={event => setBody(event.target.value)}
          />
        </label>
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
        <div className="sr-modalActions">
          <button type="button" className="sr-btn" disabled={busy} onClick={onClose}>{t('actions.cancel')}</button>
          <button type="submit" className="sr-btn sr-btnPrimary" disabled={busy}>
            {busy ? t('actions.creating') : t('actions.create')}
          </button>
        </div>
      </form>
    </div>
  )
}
