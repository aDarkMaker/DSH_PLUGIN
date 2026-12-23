import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ReadValue, SkillItem, SkillScope } from '../types.ts'
import type { SkillsRulesApi } from './api.ts'
import { errorMessage } from './api.ts'
import { MarkdownBody } from './MarkdownBody.tsx'
import { bodyOfContent, draftFromSkill, sameSkillDraft, type SkillDraft } from './skill-draft.ts'
import { SkillBadges, fill, locationOf, sourceLabel, type Translate } from './skills-rules-page-shared.tsx'

export interface SkillEditorProps {
  readonly api: SkillsRulesApi
  readonly item: SkillItem
  readonly content: ReadValue
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onDirtyChange: (dirty: boolean) => void
  readonly onMutated: () => Promise<void>
  readonly onDeleted: () => Promise<void>
}

export function SkillOverview({ item, content, t, actions }: {
  readonly item: SkillItem
  readonly content: ReadValue
  readonly t: Translate
  readonly actions?: ReactNode
}): ReactNode {
  const body = bodyOfContent(content.content)
  return (
    <div className="sr-skillView">
      <div className="sr-skillHeader">
        <div className="sr-skillHeaderMain">
          <div className="sr-skillNameRow">
            <h2 className="sr-skillName">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          {item.description.trim() !== '' ? <p className="sr-skillDescription">{item.description}</p> : null}
        </div>
        {actions !== undefined ? <div className="sr-skillActions">{actions}</div> : null}
      </div>
      <div className="sr-skillMeta">
        {item.flags.userInvocable
          ? <code className="sr-skillCommand">/{item.name}</code>
          : <span className="sr-metaMuted">{t('skills.view.userDisabled')}</span>}
        <span className={item.flags.modelInvocable ? 'sr-metaLabel' : 'sr-metaLabel sr-metaMuted'}>
          {t(item.flags.modelInvocable ? 'skills.view.modelInvocable' : 'skills.view.modelDisabled')}
        </span>
        <span className="sr-metaLabel">{sourceLabel(t, item.sourceKey)}</span>
      </div>
      {item.whenToUse.trim() !== '' ? (
        <section className="sr-skillSection">
          <h3 className="sr-skillSectionTitle">{t('skills.whenToUse')}</h3>
          <p className="sr-skillWhen">{item.whenToUse}</p>
        </section>
      ) : null}
      <section className="sr-skillSection">
        <h3 className="sr-skillSectionTitle">{t('skills.contentTitle')}</h3>
        {body.trim() === ''
          ? <p className="sr-muted">{t('common.none')}</p>
          : <MarkdownBody source={body} />}
      </section>
      <div className="sr-skillPath" title={item.path}>{item.path}</div>
    </div>
  )
}

export function SkillEditor({ api, item, content, scope, workspaceId, t, onDirtyChange, onMutated, onDeleted }: SkillEditorProps): ReactNode {
  const baseline = useMemo<SkillDraft>(() => draftFromSkill(item, content.content), [item, content.content])
  const [draft, setDraft] = useState<SkillDraft>(baseline)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = editing && !sameSkillDraft(draft, baseline)

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => () => {
    onDirtyChange(false)
  }, [onDirtyChange])

  const change = (next: Partial<SkillDraft>): void => {
    setDraft(current => ({ ...current, ...next }))
    setError(null)
  }

  const beginEdit = (): void => {
    setDraft(baseline)
    setEditing(true)
    setError(null)
  }

  const cancelEdit = (): void => {
    if (dirty && !window.confirm(t('common.discard'))) return
    setDraft(baseline)
    setEditing(false)
    setError(null)
  }

  const save = async (): Promise<void> => {
    if (busy) return
    if (draft.description.trim() === '') {
      setError(t('skills.description.required'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.saveSkill({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
        description: draft.description,
        whenToUse: draft.whenToUse,
        userInvocable: draft.userInvocable,
        modelInvocable: draft.modelInvocable,
        body: draft.body,
      })
      await onMutated()
      setBusy(false)
      setEditing(false)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (busy) return
    if (!window.confirm(fill(t('common.deleteSkillBody'), { path: item.path }))) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteItem({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
      })
      await onDeleted()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div aria-busy={busy}>
        <SkillOverview
          item={item}
          content={content}
          t={t}
          actions={(
            <>
              <button type="button" className="sr-btn sr-btnPrimary sr-btnSm" onClick={beginEdit}>
                {t('actions.edit')}
              </button>
              <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
                {busy ? t('actions.deleting') : t('actions.delete')}
              </button>
            </>
          )}
        />
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="sr-editor" aria-busy={busy}>
      <div className="sr-detailHead">
        <div className="sr-detailHeading">
          <div className="sr-detailTitleRow">
            <h2 className="sr-detailTitle">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          <div className="sr-path" title={item.path}>{item.path}</div>
        </div>
      </div>
      <div className="sr-fieldGrid">
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.description')}</span>
          <input
            className="sr-input"
            value={draft.description}
            disabled={busy}
            onChange={event => change({ description: event.target.value })}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.whenToUse')}</span>
          <input
            className="sr-input"
            value={draft.whenToUse}
            disabled={busy}
            onChange={event => change({ whenToUse: event.target.value })}
          />
        </label>
      </div>
      <fieldset className="sr-fieldset">
        <legend className="sr-fieldLabel">{t('skills.flags')}</legend>
        <div className="sr-checks">
          <label className="sr-check">
            <input
              type="checkbox"
              checked={draft.userInvocable}
              disabled={busy}
              onChange={event => change({ userInvocable: event.target.checked })}
            />
            <span>
              <span className="sr-checkTitle">{t('skills.userInvocable')}</span>
              <span className="sr-checkHint">{fill(t('skills.userInvocable.hint'), { name: item.name })}</span>
            </span>
          </label>
          <label className="sr-check">
            <input
              type="checkbox"
              checked={draft.modelInvocable}
              disabled={busy}
              onChange={event => change({ modelInvocable: event.target.checked })}
            />
            <span>
              <span className="sr-checkTitle">{t('skills.modelInvocable')}</span>
              <span className="sr-checkHint">{t('skills.modelInvocable.hint')}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <label className="sr-field sr-fieldBody">
        <span className="sr-fieldLabel">{t('skills.body')}</span>
        <textarea
          className="sr-textarea"
          value={draft.body}
          disabled={busy}
          rows={18}
          spellCheck={false}
          onChange={event => change({ body: event.target.value })}
        />
      </label>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      <div className="sr-footer">
        {dirty ? <span className="sr-unsaved">{t('common.unsaved')}</span> : null}
        <span className="sr-spacer" />
        <button type="button" className="sr-btn" disabled={busy} onClick={cancelEdit}>
          {t('actions.cancel')}
        </button>
        <button type="button" className="sr-btn sr-btnPrimary" disabled={busy || !dirty} onClick={() => { void save() }}>
          {busy ? t('actions.saving') : t('actions.save')}
        </button>
      </div>
    </div>
  )
}

export function SkillView({ item, content, t, api, scope, workspaceId, onDeleted }: {
  readonly item: SkillItem
  readonly content: ReadValue
  readonly t: Translate
  readonly api: SkillsRulesApi
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly onDeleted: () => Promise<void>
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async (): Promise<void> => {
    if (!item.editable || busy) return
    if (!window.confirm(fill(t('common.deleteSkillBody'), { path: item.path }))) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteItem({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
      })
      await onDeleted()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const actions = item.editable ? (
    <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
      {busy ? t('actions.deleting') : t('actions.delete')}
    </button>
  ) : null

  if (item.valid) {
    return (
      <>
        <SkillOverview item={item} content={content} t={t} actions={actions} />
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      </>
    )
  }

  return (
    <div className="sr-skillView">
      <div className="sr-skillHeader">
        <div className="sr-skillHeaderMain">
          <div className="sr-skillNameRow">
            <h2 className="sr-skillName">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          {item.description.trim() !== '' ? <p className="sr-skillDescription">{item.description}</p> : null}
        </div>
        {actions !== null ? <div className="sr-skillActions">{actions}</div> : null}
      </div>
      <div className="sr-warningBlock">
        <ul className="sr-issues">
          {item.issues.map(issue => <li key={issue}>{issue}</li>)}
        </ul>
      </div>
      <div className="sr-skillPath" title={item.path}>{item.path}</div>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
    </div>
  )
}
