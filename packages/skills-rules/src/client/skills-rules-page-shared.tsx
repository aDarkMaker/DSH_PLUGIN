import type { ReactNode } from 'react'
import type { RuleItem, RuleRole, SkillItem, SkillScope } from '../types.ts'
import type { SkillsRulesApi } from './api.ts'

export type Translate = (key: string) => string
export type Tab = 'skills' | 'rules' | 'sources'

export interface WorkspaceEntry {
  readonly workspaceId: string
  readonly title: string
  readonly path: string
}

export interface WorkspaceListSource {
  getSnapshot(): { readonly items: readonly WorkspaceEntry[] }
  subscribe(listener: () => void): () => void
}

export interface SkillsRulesPageProps {
  readonly api: SkillsRulesApi
  readonly workspaces: WorkspaceListSource
  readonly openPlugins: () => void
  readonly t: Translate
}


export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

export function splitPath(value: string): string[] {
  return value.split(/[\\/]+/).filter(part => part !== '')
}

export function baseName(value: string): string {
  return splitPath(value).at(-1) ?? value
}

export function shortDir(value: string): string {
  return splitPath(value).slice(-2).join('/') || value
}

export function joinPath(base: string, ...parts: string[]): string {
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  return [base.replace(/[\\/]+$/, ''), ...parts].join(separator)
}

export function filenameOfRule(value: string): string {
  return baseName(value)
}

export function sourceLabel(t: Translate, key: string): string {
  const label = t(`skills.source.${key}`)
  return label === `skills.source.${key}` ? key : label
}

export function roleLabel(t: Translate, role: RuleRole): string {
  return t(`rules.role.${role}`)
}

export function locationOf(request: { readonly scope: SkillScope; readonly workspaceId: string }): {
  readonly scope: SkillScope
  readonly workspaceId?: string
} {
  return request.scope === 'project'
    ? { scope: 'project', workspaceId: request.workspaceId }
    : { scope: 'global' }
}

export function Badge({ children, tone }: { readonly children: ReactNode; readonly tone?: 'warn' | 'strong' }): ReactNode {
  return <span className={tone === undefined ? 'sr-badge' : `sr-badge sr-badge-${tone}`}>{children}</span>
}

export function SkillBadges({ item, t }: { readonly item: SkillItem; readonly t: Translate }): ReactNode {
  return (
    <>
      <Badge>{sourceLabel(t, item.sourceKey)}</Badge>
      {!item.editable ? <Badge>{t('common.readOnly')}</Badge> : null}
      {!item.valid ? <Badge tone="warn">{t('common.invalid')}</Badge> : null}
      {item.shadowedBy !== null ? <Badge tone="warn">{t('common.shadowed')}</Badge> : null}
    </>
  )
}

export function RuleBadges({ item, t }: { readonly item: RuleItem; readonly t: Translate }): ReactNode {
  return <Badge>{roleLabel(t, item.role)}</Badge>
}
