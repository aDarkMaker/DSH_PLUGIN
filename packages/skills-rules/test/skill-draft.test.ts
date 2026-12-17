import { describe, expect, test } from 'bun:test'
import { bodyOfContent, draftFromSkill, sameSkillDraft } from '../src/client/skill-draft.ts'
import type { SkillItem } from '../src/types.ts'

const item: SkillItem = {
  id: 'skill:test',
  name: 'test-skill',
  description: 'A test skill',
  whenToUse: 'For tests',
  scope: 'project',
  sourceKey: 'project-dsh',
  rank: 100,
  path: '/tmp/skills/test-skill/SKILL.md',
  format: 'directory',
  editable: true,
  shadowedBy: null,
  flags: { userInvocable: true, modelInvocable: false },
  valid: true,
  issues: [],
  size: 100,
}

describe('skill editor draft', () => {
  test('strips frontmatter and one following newline without touching body indentation', () => {
    expect(bodyOfContent('---\nname: test-skill\ndescription: x\n---\n\n  # Heading\n')).toBe('  # Heading\n')
    expect(bodyOfContent('---\r\nname: test-skill\r\ndescription: x\r\n---\r\nBody')).toBe('Body')
    expect(bodyOfContent('no frontmatter')).toBe('no frontmatter')
    expect(bodyOfContent('---\nname: test-skill\ndescription: x\n---\nBody')).toBe('Body')
  })

  test('builds a draft from the list item and keeps flag edits detectable', () => {
    const draft = draftFromSkill(item, '---\nname: test-skill\ndescription: A test skill\n---\n\nBody')
    expect(draft).toEqual({
      description: 'A test skill',
      whenToUse: 'For tests',
      userInvocable: true,
      modelInvocable: false,
      body: 'Body',
    })
    expect(sameSkillDraft(draft, { ...draft })).toBe(true)
    expect(sameSkillDraft(draft, { ...draft, modelInvocable: true })).toBe(false)
    expect(sameSkillDraft(draft, { ...draft, body: 'Body\n' })).toBe(false)
  })
})
