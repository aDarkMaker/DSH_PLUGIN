import type { SkillItem } from '../types.ts'

export interface SkillDraft {
  readonly description: string
  readonly whenToUse: string
  readonly userInvocable: boolean
  readonly modelInvocable: boolean
  readonly body: string
}

export function bodyOfContent(content: string): string {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content)
  if (match === null) return content
  const body = content.slice(match[0].length)
  if (body.startsWith('\r\n')) return body.slice(2)
  if (body.startsWith('\n')) return body.slice(1)
  return body
}

export function draftFromSkill(item: SkillItem, content: string): SkillDraft {
  return {
    description: item.description,
    whenToUse: item.whenToUse,
    userInvocable: item.flags.userInvocable,
    modelInvocable: item.flags.modelInvocable,
    body: bodyOfContent(content),
  }
}

export function sameSkillDraft(a: SkillDraft, b: SkillDraft): boolean {
  return a.description === b.description
    && a.whenToUse === b.whenToUse
    && a.userInvocable === b.userInvocable
    && a.modelInvocable === b.modelInvocable
    && a.body === b.body
}
