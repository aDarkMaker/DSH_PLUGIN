import { useEffect, useState, type ReactNode } from 'react'
import type { ReadValue, RuleItem, SkillScope, SkillsRulesView } from '../types.ts'
import type { SkillsRulesApi } from './api.ts'
import { errorMessage } from './api.ts'
import { RuleBadges, baseName, fill, filenameOfRule, locationOf, sourceLabel, type Translate } from './skills-rules-page-shared.tsx'

export interface RuleEditorProps {
  readonly api: SkillsRulesApi
  readonly item: RuleItem
  readonly content: ReadValue
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onDirtyChange: (dirty: boolean) => void
  readonly onMutated: () => Promise<void>
  readonly onDeleted: () => Promise<void>
}

export function RuleEditor({ api, item, content, scope, workspaceId, t, onDirtyChange, onMutated, onDeleted }: RuleEditorProps): ReactNode {
  const baseline = content.exists ? content.content : ''
  const [draft, setDraft] = useState(baseline)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = draft !== baseline

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => () => {
    onDirtyChange(false)
  }, [onDirtyChange])

  const save = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api.saveRule({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: item.exists ? content.revision : null,
        content: draft,
      })
      await onMutated()
      setBusy(false)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (busy || !item.exists) return
    if (!window.confirm(fill(t('common.deleteRuleBody'), { path: item.path }))) return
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

  const canSave = !busy && dirty && (item.exists || draft.trim() !== '')

  return (
    <div className="sr-editor" aria-busy={busy}>
      <div className="sr-detailHead">
        <div className="sr-detailHeading">
          <div className="sr-detailTitleRow">
            <h2 className="sr-detailTitle">{filenameOfRule(item.path)}</h2>
            <RuleBadges item={item} t={t} />
          </div>
          <div className="sr-path" title={item.path}>{item.path}</div>
        </div>
        {item.exists ? (
          <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
            {busy ? t('actions.deleting') : t('actions.delete')}
          </button>
        ) : null}
      </div>
      <label className="sr-field sr-fieldBody">
        <span className="sr-fieldLabel">{t('rules.content')}</span>
        <textarea
          className="sr-textarea"
          value={draft}
          disabled={busy}
          rows={20}
          spellCheck={false}
          onChange={event => { setDraft(event.target.value); setError(null) }}
        />
      </label>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      <div className="sr-footer">
        {dirty ? <span className="sr-unsaved">{t('common.unsaved')}</span> : null}
        <span className="sr-spacer" />
        {item.exists ? (
          <button type="button" className="sr-btn" disabled={busy || !dirty} onClick={() => { setDraft(baseline); setError(null) }}>
            {t('actions.revert')}
          </button>
        ) : null}
        <button type="button" className="sr-btn sr-btnPrimary" disabled={!canSave} onClick={() => { void save() }}>
          {busy ? t('actions.saving') : item.exists ? t('actions.save') : t('rules.create')}
        </button>
      </div>
    </div>
  )
}

export function SourcesView({ view, t, openPlugins }: {
  readonly view: SkillsRulesView
  readonly t: Translate
  readonly openPlugins: () => void
}): ReactNode {
  const existingRules = view.rules.filter(item => item.exists)
  return (
    <div className="sr-sources">
      <section className="sr-sourceSection">
        <h2 className="sr-sourceHeading">{t('sources.skills')}</h2>
        <div className="sr-sourceList">
          {view.sources.map(source => (
            <div key={source.key} className="sr-sourceRow">
              <span className="sr-rank">{source.rank}</span>
              <span className="sr-sourceInfo">
                <span className="sr-sourceName">{sourceLabel(t, source.key)}</span>
                <span className="sr-path">{source.path}</span>
              </span>
              {!source.editable ? <span className="sr-sourceState">{t('sources.readOnly')}</span> : null}
            </div>
          ))}
        </div>
      </section>
      <section className="sr-sourceSection">
        <h2 className="sr-sourceHeading">{t('sources.rules')}</h2>
        {existingRules.length === 0 ? (
          <p className="sr-muted">{t('common.none')}</p>
        ) : (
          <div className="sr-sourceList">
            {existingRules.map(rule => (
              <div key={rule.id} className="sr-sourceRow">
                <span className="sr-rank">{rule.order + 1}</span>
                <span className="sr-sourceInfo">
                  <span className="sr-sourceName">{baseName(rule.path)}</span>
                  <span className="sr-path">{rule.path}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="sr-sourceSection">
        <div className="sr-sourceHeadRow">
          <h2 className="sr-sourceHeading">{t('sources.config')}</h2>
          <button type="button" className="sr-btn sr-btnSm" onClick={openPlugins}>{t('actions.openPlugins')}</button>
        </div>
        <dl className="sr-configList">
          <div className="sr-configRow"><dt>{t('sources.dshHome')}</dt><dd>{view.config.dshHome}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.agentsHome')}</dt><dd>{view.config.agentsHome}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.bundledDir')}</dt><dd>{view.config.bundledSkillDir ?? t('sources.unset')}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.instructionFiles')}</dt><dd>{view.config.instructionFiles.join(', ')}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.localInstructionFiles')}</dt><dd>{view.config.localInstructionFiles.join(', ')}</dd></div>
        </dl>
      </section>
    </div>
  )
}
