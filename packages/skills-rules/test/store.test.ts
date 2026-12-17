import { afterEach, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SkillsRulesStore, type StoreEnvironment } from '../src/store.ts'
import type { WorkspaceInfo } from '../src/types.ts'

interface Fixture {
  readonly root: string
  readonly env: StoreEnvironment
  readonly workspace: WorkspaceInfo
  readonly projectRoot: string
  readonly store: SkillsRulesStore
  write(relative: string, content: string): Promise<string>
}

const fixtures: Fixture[] = []

async function fixture(): Promise<Fixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-skills-rules-'))
  const projectRoot = path.join(root, 'project')
  const workspacePath = path.join(projectRoot, 'apps', 'web')
  await mkdir(path.join(projectRoot, '.git'), { recursive: true })
  await mkdir(workspacePath, { recursive: true })
  const env: StoreEnvironment = {
    dshHome: path.join(root, 'home', '.dsh'),
    agentsHome: path.join(root, 'home', '.agents'),
    bundledSkillDir: path.join(root, 'bundled'),
  }
  const workspace: WorkspaceInfo = { workspaceId: 'w1', title: 'Web', path: workspacePath }
  const value: Fixture = {
    root,
    env,
    workspace,
    projectRoot,
    store: new SkillsRulesStore(env),
    write: async (relative, content) => {
      const file = path.join(root, relative)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, content, 'utf8')
      return file
    },
  }
  fixtures.push(value)
  return value
}

afterEach(async () => {
  for (const item of fixtures.splice(0)) await rm(item.root, { recursive: true, force: true })
})

function skill(name: string, description: string, extra = ''): string {
  return `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n`
}

describe('SkillsRulesStore', () => {
  test('lists only the selected scope and resolves skill precedence', async () => {
    const { env, store, workspace, write, projectRoot } = await fixture()
    await write('home/.dsh/skills/shared-skill/SKILL.md', skill('shared-skill', 'from user dsh'))
    await write('home/.agents/skills/shared-skill/SKILL.md', skill('shared-skill', 'from user agents'))
    await write('home/.dsh/skills/only-global/SKILL.md', skill('only-global', 'global only'))
    await write('home/.agents/skills/flat-skill.md', skill('flat-skill', 'flat file'))

    const global = await store.list({ scope: 'global' })
    expect(global.skills.map(item => item.name)).toEqual(['only-global', 'shared-skill', 'flat-skill', 'shared-skill'])
    const winner = global.skills.find(item => item.name === 'shared-skill' && item.sourceKey === 'user-dsh')!
    const loser = global.skills.find(item => item.name === 'shared-skill' && item.sourceKey === 'user-agents')!
    expect(winner.shadowedBy).toBeNull()
    expect(loser.shadowedBy).toBe(winner.id)
    expect(global.skills.find(item => item.name === 'flat-skill')?.format).toBe('file')
    expect(global.sources.map(source => source.rank)).toEqual([400, 500, 600])
    expect(global.sources.find(source => source.key === 'bundled')?.editable).toBe(false)
    expect(global.rules.map(rule => rule.path)).toEqual([
      path.join(env.dshHome, 'AGENTS.md'),
      path.join(env.agentsHome, 'AGENTS.md'),
    ])

    await write('project/.dsh/skills/project-skill/SKILL.md', skill('project-skill', 'project scoped'))
    await write('project/.agents/skills/project-skill/SKILL.md', skill('project-skill', 'shadowed in project'))
    const project = await store.list({ scope: 'project' }, workspace)
    expect(project.projectRoot).toBe(projectRoot)
    expect(project.skills.map(item => item.name)).toEqual(['project-skill', 'project-skill'])
    expect(project.skills[0]!.sourceKey).toBe('project-dsh')
    expect(project.skills[1]!.shadowedBy).toBe(project.skills[0]!.id)
    expect(project.sources.map(source => source.key)).toEqual(['project-dsh', 'project-agents'])
  })

  test('builds the project rule chain from broad to specific', async () => {
    const { store, workspace, write, projectRoot } = await fixture()
    const rootRule = path.join(projectRoot, 'AGENTS.md')
    const localRule = path.join(projectRoot, 'CLAUDE.local.md')
    const workspaceRule = path.join(workspace.path, 'AGENTS.md')
    const siblingRule = path.join(projectRoot, 'apps', 'other.md')
    await writeFile(rootRule, 'root rule')
    await writeFile(localRule, 'local rule')
    await writeFile(workspaceRule, 'workspace rule')
    await writeFile(siblingRule, 'not a rule')

    const view = await store.list({ scope: 'project' }, workspace)
    expect(view.rules.filter(rule => rule.exists).map(rule => rule.path)).toEqual([rootRule, localRule, workspaceRule])
    expect(view.rules.filter(rule => rule.exists).map(rule => rule.role)).toEqual(['base', 'local', 'base'])
    expect(view.rules.length).toBe(12)
    expect(view.rules.find(rule => rule.path === workspaceRule)?.order).toBe(8)
  })

  test('creates and edits a skill while preserving unknown frontmatter', async () => {
    const { store, workspace, root, write } = await fixture()
    const created = await store.createSkill({
      scope: 'project',
      workspaceId: workspace.workspaceId,
      name: 'review-helper',
      description: 'First description',
      whenToUse: 'When reviewing',
      userInvocable: true,
      modelInvocable: true,
      body: '# Review helper\n',
    }, workspace)
    const file = path.join(root, 'project', '.dsh', 'skills', 'review-helper', 'SKILL.md')
    expect(await readFile(file, 'utf8')).toContain('name: review-helper')
    const view = await store.list({ scope: 'project' }, workspace)
    expect(view.skills.find(item => item.id === created.id)?.description).toBe('First description')

    const read = await store.read({ scope: 'project', id: created.id }, workspace)
    expect(read.revision).not.toBeNull()
    const oldText = await readFile(file, 'utf8')
    await writeFile(file, oldText.replace('description: First description', 'description: First description\nmetadata:\n  owner: design'))
    const refreshed = await store.read({ scope: 'project', id: created.id }, workspace)
    const saved = await store.saveSkill({
      scope: 'project',
      id: created.id,
      expectedRevision: refreshed.revision!,
      description: 'Edited description',
      whenToUse: '',
      userInvocable: false,
      modelInvocable: false,
      body: '## Edited body\n',
    }, workspace)
    const text = await readFile(file, 'utf8')
    expect(text).toContain('description: Edited description')
    expect(text).toContain('owner: design')
    expect(text).toContain('user-invocable: false')
    expect(text).toContain('disable-model-invocation: true')
    expect(text).not.toContain('whenToUse')
    expect(text).toContain('## Edited body')
    expect(saved.revision).not.toBe(refreshed.revision)
    await expect(store.saveSkill({
      scope: 'project',
      id: created.id,
      expectedRevision: refreshed.revision!,
      description: 'Stale write',
      whenToUse: '',
      userInvocable: true,
      modelInvocable: true,
      body: '',
    }, workspace)).rejects.toThrow('changed on disk')
  })

  test('reports invalid skills and refuses to overwrite them through the form', async () => {
    const { store, write, workspace } = await fixture()
    await write('project/.dsh/skills/broken/SKILL.md', '---\nname: Broken Name\ndescription: ""\n---\nBody')
    const view = await store.list({ scope: 'project' }, workspace)
    const broken = view.skills[0]!
    expect(broken.valid).toBe(false)
    expect(broken.issues.length).toBeGreaterThan(0)
    const read = await store.read({ scope: 'project', id: broken.id }, workspace)
    expect(read.exists).toBe(true)
    await expect(store.saveSkill({
      scope: 'project',
      id: broken.id,
      expectedRevision: read.revision!,
      description: 'Fix',
      whenToUse: '',
      userInvocable: true,
      modelInvocable: true,
      body: 'Body',
    }, workspace)).rejects.toThrow('Invalid skills')
  })

  test('validates skill names, blocks duplicates and deletes only the selected skill directory', async () => {
    const { store, workspace, root } = await fixture()
    for (const name of ['Bad_Name', 'bad name', 'bad/name', '']) {
      await expect(store.createSkill({
        scope: 'global',
        name,
        description: 'x',
        whenToUse: '',
        userInvocable: true,
        modelInvocable: true,
        body: '',
      })).rejects.toThrow('kebab-case')
    }
    const created = await store.createSkill({
      scope: 'global',
      name: 'unique-skill',
      description: 'x',
      whenToUse: '',
      userInvocable: true,
      modelInvocable: true,
      body: '',
    })
    await expect(store.createSkill({
      scope: 'global',
      name: 'unique-skill',
      description: 'x',
      whenToUse: '',
      userInvocable: true,
      modelInvocable: true,
      body: '',
    })).rejects.toThrow('already exists')
    const file = path.join(root, 'home', '.dsh', 'skills', 'unique-skill', 'SKILL.md')
    const read = await store.read({ scope: 'global', id: created.id })
    await expect(store.deleteItem({
      scope: 'global',
      id: created.id,
      expectedRevision: 'wrong',
    })).rejects.toThrow('changed on disk')
    await store.deleteItem({ scope: 'global', id: created.id, expectedRevision: read.revision! })
    await expect(readFile(file, 'utf8')).rejects.toThrow()
  })

  test('creates, edits and deletes rules with conflict checks', async () => {
    const { store, env, workspace } = await fixture()
    const view = await store.list({ scope: 'global' })
    const rule = view.rules[0]!
    expect(rule.exists).toBe(false)
    const created = await store.saveRule({
      scope: 'global',
      id: rule.id,
      expectedRevision: null,
      content: '# Global rules\n',
    })
    expect(created.revision).not.toBe('')
    const read = await store.read({ scope: 'global', id: rule.id })
    expect(read.content).toBe('# Global rules\n')
    await expect(store.saveRule({
      scope: 'global',
      id: rule.id,
      expectedRevision: null,
      content: 'overwrite',
    })).rejects.toThrow('changed on disk')
    await store.saveRule({
      scope: 'global',
      id: rule.id,
      expectedRevision: read.revision!,
      content: '# Updated\n',
    })
    expect(await readFile(path.join(env.dshHome, 'AGENTS.md'), 'utf8')).toBe('# Updated\n')

    const projectView = await store.list({ scope: 'project' }, workspace)
    const projectRule = projectView.rules.find(item => item.path === path.join(projectView.projectRoot!, 'AGENTS.md'))!
    await store.saveRule({
      scope: 'project',
      workspaceId: workspace.workspaceId,
      id: projectRule.id,
      expectedRevision: null,
      content: 'Project rule',
    }, workspace)
    await store.deleteItem({
      scope: 'project',
      id: projectRule.id,
      expectedRevision: (await store.read({ scope: 'project', id: projectRule.id }, workspace)).revision!,
    }, workspace)
    await expect(readFile(projectRule.path, 'utf8')).rejects.toThrow()
  })

  test('refuses to save through a symlink that leaves its managed root', async () => {
    const { store, write, root, workspace } = await fixture()
    const outside = path.join(root, 'outside')
    await mkdir(outside, { recursive: true })
    await writeFile(path.join(outside, 'SKILL.md'), skill('escaped', 'outside root'))
    await mkdir(path.join(root, 'project', '.dsh', 'skills'), { recursive: true })
    await symlink(outside, path.join(root, 'project', '.dsh', 'skills', 'escaped'), 'dir')
    const view = await store.list({ scope: 'project' }, workspace)
    const escaped = view.skills.find(item => item.name === 'escaped')!
    expect(escaped.path).toContain('escaped')
    const read = await store.read({ scope: 'project', id: escaped.id }, workspace)
    await expect(store.saveSkill({
      scope: 'project',
      id: escaped.id,
      expectedRevision: read.revision!,
      description: 'changed',
      whenToUse: '',
      userInvocable: true,
      modelInvocable: true,
      body: 'changed',
    }, workspace)).rejects.toThrow('escapes')
  })
})
