import { createHash } from 'node:crypto';
import { access, mkdir, readFile, readdir, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { isSkillName, } from "./types.js";
const DEFAULT_INSTRUCTION_FILES = ['AGENTS.md', 'CLAUDE.md'];
const DEFAULT_LOCAL_INSTRUCTION_FILES = ['AGENTS.local.md', 'CLAUDE.local.md'];
const MAX_EDITABLE_BYTES = 256 * 1024;
export function defaultStoreEnvironment() {
    return {
        dshHome: process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh'),
        agentsHome: process.env.DSH_AGENTS_HOME?.trim() || path.join(os.homedir(), '.agents'),
        bundledSkillDir: process.env.DSH_BUNDLED_SKILL_DIR?.trim() || null,
    };
}
function hashText(text) {
    return createHash('sha256').update(text).digest('hex');
}
function itemId(kind, filePath) {
    return `${kind}:${createHash('sha256').update(path.resolve(filePath)).digest('hex').slice(0, 20)}`;
}
function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
async function exists(filePath) {
    try {
        await access(filePath);
        return true;
    }
    catch {
        return false;
    }
}
function splitFrontmatter(text) {
    const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
    if (match === null)
        return null;
    return { yaml: match[1] ?? '', body: text.slice(match[0].length) };
}
function booleanValue(value) {
    if (typeof value === 'boolean')
        return value;
    if (value === 1 || value === 0)
        return value === 1;
    if (typeof value !== 'string')
        return undefined;
    const normalized = value.trim().toLowerCase();
    if (['true', 'yes', 'on', '1'].includes(normalized))
        return true;
    if (['false', 'no', 'off', '0'].includes(normalized))
        return false;
    return undefined;
}
function messageOf(error) {
    return error instanceof Error ? error.message : String(error);
}
function parseSkillSource(text, fallbackName) {
    const fallback = {
        data: {},
        body: text,
        name: fallbackName,
        description: '',
        whenToUse: '',
        flags: { userInvocable: true, modelInvocable: true },
        issues: [],
    };
    const split = splitFrontmatter(text);
    if (split === null)
        return { ...fallback, issues: ['缺少 YAML frontmatter'] };
    let parsed;
    try {
        parsed = parseYaml(split.yaml);
    }
    catch (error) {
        return { ...fallback, body: split.body, issues: [`YAML 解析失败：${messageOf(error)}`] };
    }
    if (!isObject(parsed))
        return { ...fallback, body: split.body, issues: ['frontmatter 必须是 YAML 对象'] };
    const issues = [];
    const rawName = parsed.name;
    const rawDescription = parsed.description;
    let name = fallbackName;
    if (typeof rawName !== 'string' || rawName.trim() === '') {
        issues.push('需要字符串 name');
    }
    else {
        name = rawName;
        if (!isSkillName(name))
            issues.push('name 必须是 kebab-case（小写字母、数字、连字符）');
    }
    if (typeof rawDescription !== 'string' || rawDescription.trim() === '')
        issues.push('需要非空 description');
    const description = typeof rawDescription === 'string' ? rawDescription : '';
    const whenToUse = typeof parsed.whenToUse === 'string' ? parsed.whenToUse : '';
    if (parsed.whenToUse !== undefined && typeof parsed.whenToUse !== 'string')
        issues.push('whenToUse 必须是字符串');
    let userInvocable = true;
    if (parsed['user-invocable'] !== undefined) {
        const parsedFlag = booleanValue(parsed['user-invocable']);
        if (parsedFlag === undefined)
            issues.push('user-invocable 必须是布尔值');
        else
            userInvocable = parsedFlag;
    }
    let modelInvocable = true;
    if (parsed['disable-model-invocation'] !== undefined) {
        const parsedFlag = booleanValue(parsed['disable-model-invocation']);
        if (parsedFlag === undefined)
            issues.push('disable-model-invocation 必须是布尔值');
        else
            modelInvocable = !parsedFlag;
    }
    if (parsed.metadata !== undefined && !isObject(parsed.metadata))
        issues.push('metadata 必须是对象');
    return {
        data: parsed,
        body: split.body,
        name,
        description,
        whenToUse,
        flags: { userInvocable, modelInvocable },
        issues,
    };
}
function renderSkill(parsed, next) {
    const data = { ...parsed.data, name: next.name, description: next.description };
    if (next.whenToUse.trim() !== '')
        data.whenToUse = next.whenToUse;
    else
        delete data.whenToUse;
    if (next.userInvocable)
        delete data['user-invocable'];
    else
        data['user-invocable'] = false;
    if (next.modelInvocable)
        delete data['disable-model-invocation'];
    else
        data['disable-model-invocation'] = true;
    const yaml = stringifyYaml(data, { lineWidth: 0 }).trimEnd();
    const body = next.body.startsWith('\n') ? next.body : `\n${next.body}`;
    return `---\n${yaml}\n---\n${body}`;
}
function normalizeScope(scope) {
    if (scope !== 'global' && scope !== 'project')
        throw new Error('Unknown scope');
    return scope;
}
function requireWorkspace(workspace) {
    if (workspace === null || workspace === undefined)
        throw new Error('Select a workspace first');
    return workspace;
}
async function projectRootOf(workspacePath) {
    let current = path.resolve(workspacePath);
    while (true) {
        if (await exists(path.join(current, '.git')))
            return current;
        const parent = path.dirname(current);
        if (parent === current)
            return path.resolve(workspacePath);
        current = parent;
    }
}
function isInside(root, target) {
    const rel = path.relative(root, target);
    return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}
async function realTarget(target) {
    let probe = target;
    while (true) {
        try {
            const real = await realpath(probe);
            const suffix = path.relative(probe, target);
            return suffix === '' ? real : path.join(real, suffix);
        }
        catch {
            const parent = path.dirname(probe);
            if (parent === probe)
                return target;
            probe = parent;
        }
    }
}
async function assertInside(root, target) {
    const resolvedRoot = await realTarget(path.resolve(root));
    const resolvedTarget = await realTarget(path.resolve(target));
    if (!isInside(path.resolve(resolvedRoot), path.resolve(resolvedTarget)))
        throw new Error('Path escapes its managed root');
}
async function writeAtomic(filePath, content) {
    await mkdir(path.dirname(filePath), { recursive: true });
    const temp = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
    try {
        await writeFile(temp, content, 'utf8');
        await rename(temp, filePath);
    }
    finally {
        await unlink(temp).catch(() => { });
    }
}
export class SkillsRulesStore {
    env;
    constructor(env = defaultStoreEnvironment()) {
        this.env = env;
    }
    skillRoots(scope, projectRoot) {
        if (scope === 'project') {
            if (projectRoot === null)
                return [];
            return [
                { key: 'project-dsh', scope, rank: 100, path: path.join(projectRoot, '.dsh', 'skills'), editable: true },
                { key: 'project-agents', scope, rank: 200, path: path.join(projectRoot, '.agents', 'skills'), editable: true },
            ];
        }
        const roots = [
            { key: 'user-dsh', scope, rank: 400, path: path.join(this.env.dshHome, 'skills'), editable: true },
            { key: 'user-agents', scope, rank: 500, path: path.join(this.env.agentsHome, 'skills'), editable: true },
        ];
        if (this.env.bundledSkillDir !== null) {
            roots.push({ key: 'bundled', scope, rank: 600, path: this.env.bundledSkillDir, editable: false });
        }
        return roots;
    }
    config() {
        return {
            dshHome: this.env.dshHome,
            agentsHome: this.env.agentsHome,
            bundledSkillDir: this.env.bundledSkillDir,
            instructionFiles: DEFAULT_INSTRUCTION_FILES,
            localInstructionFiles: DEFAULT_LOCAL_INSTRUCTION_FILES,
        };
    }
    async scopeContext(scopeInput, workspaceInput) {
        const scope = normalizeScope(scopeInput);
        const workspace = scope === 'project' ? requireWorkspace(workspaceInput) : null;
        const projectRoot = workspace === null ? null : await projectRootOf(workspace.path);
        return { scope, workspace, projectRoot };
    }
    async list(request, workspaceInput = null) {
        const { scope, workspace, projectRoot } = await this.scopeContext(request.scope, workspaceInput);
        const roots = this.skillRoots(scope, projectRoot);
        const sources = await Promise.all(roots.map(async (root) => ({
            key: root.key,
            scope: root.scope,
            rank: root.rank,
            path: root.path,
            exists: await exists(root.path),
            editable: root.editable,
        })));
        const skills = await this.scanSkills(roots);
        const rules = await this.scanRules(scope, projectRoot, workspace);
        return {
            scope,
            workspace,
            projectRoot,
            skills,
            rules,
            sources,
            config: this.config(),
        };
    }
    async scanSkills(roots) {
        const collected = [];
        for (const root of roots) {
            let entries;
            try {
                entries = await readdir(root.path, { withFileTypes: true });
            }
            catch {
                continue;
            }
            for (const entry of entries) {
                if (entry.name.startsWith('.'))
                    continue;
                const entryPath = path.join(root.path, entry.name);
                let entryStat;
                try {
                    entryStat = await stat(entryPath);
                }
                catch {
                    continue;
                }
                if (entryStat.isDirectory()) {
                    const filePath = path.join(entryPath, 'SKILL.md');
                    let fileStat;
                    try {
                        fileStat = await stat(filePath);
                        if (!fileStat.isFile())
                            continue;
                    }
                    catch {
                        continue;
                    }
                    let text;
                    try {
                        text = await readFile(filePath, 'utf8');
                    }
                    catch {
                        continue;
                    }
                    const parsed = parseSkillSource(text, entry.name);
                    collected.push(this.toSkillItem(root, filePath, 'directory', fileStat.size, parsed));
                }
                else if (entryStat.isFile() && entry.name.endsWith('.md') && entry.name !== 'SKILL.md') {
                    let text;
                    try {
                        text = await readFile(entryPath, 'utf8');
                    }
                    catch {
                        continue;
                    }
                    const parsed = parseSkillSource(text, entry.name.replace(/\.md$/, ''));
                    collected.push(this.toSkillItem(root, entryPath, 'file', entryStat.size, parsed));
                }
            }
        }
        const winners = new Map();
        for (const item of [...collected].sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path))) {
            if (!item.valid)
                continue;
            if (!winners.has(item.name))
                winners.set(item.name, item);
        }
        return collected
            .map(item => {
            const winner = winners.get(item.name);
            return { ...item, shadowedBy: winner !== undefined && winner.id !== item.id ? winner.id : null };
        })
            .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
    }
    toSkillItem(root, filePath, format, size, parsed) {
        return {
            id: itemId('skill', filePath),
            name: parsed.name,
            description: parsed.description,
            whenToUse: parsed.whenToUse,
            scope: root.scope,
            sourceKey: root.key,
            rank: root.rank,
            path: filePath,
            format,
            editable: root.editable,
            shadowedBy: null,
            flags: parsed.flags,
            valid: parsed.issues.length === 0,
            issues: parsed.issues,
            size,
        };
    }
    async scanRules(scope, projectRoot, workspace) {
        const candidates = [];
        if (scope === 'global') {
            candidates.push({ path: path.join(this.env.dshHome, 'AGENTS.md'), role: 'global' });
            candidates.push({ path: path.join(this.env.agentsHome, 'AGENTS.md'), role: 'global' });
        }
        else if (projectRoot !== null && workspace !== null) {
            const relative = path.relative(projectRoot, path.resolve(workspace.path));
            const segments = relative === '' ? [] : relative.split(path.sep);
            let current = projectRoot;
            const dirs = [current];
            for (const segment of segments) {
                current = path.join(current, segment);
                dirs.push(current);
            }
            for (const dir of dirs) {
                for (const name of DEFAULT_INSTRUCTION_FILES)
                    candidates.push({ path: path.join(dir, name), role: 'base' });
                for (const name of DEFAULT_LOCAL_INSTRUCTION_FILES)
                    candidates.push({ path: path.join(dir, name), role: 'local' });
            }
        }
        const rules = [];
        for (let index = 0; index < candidates.length; index += 1) {
            const candidate = candidates[index];
            let existsFlag = false;
            let size = 0;
            try {
                const fileStat = await stat(candidate.path);
                existsFlag = fileStat.isFile();
                size = existsFlag ? fileStat.size : 0;
            }
            catch {
                existsFlag = false;
            }
            rules.push({
                id: itemId('rule', candidate.path),
                path: candidate.path,
                scope,
                role: candidate.role,
                order: index,
                exists: existsFlag,
                editable: true,
                size,
            });
        }
        return rules;
    }
    async locateSkill(scopeInput, workspaceInput, id) {
        const { scope, projectRoot } = await this.scopeContext(scopeInput, workspaceInput);
        const roots = this.skillRoots(scope, projectRoot);
        const items = await this.scanSkills(roots);
        const item = items.find(candidate => candidate.id === id);
        if (item === undefined)
            throw new Error('Skill not found. Refresh the list.');
        const root = roots.find(candidate => candidate.key === item.sourceKey);
        if (root === undefined)
            throw new Error('Skill source root not found');
        return { item, root };
    }
    async locateRule(scopeInput, workspaceInput, id) {
        const { workspace, projectRoot } = await this.scopeContext(scopeInput, workspaceInput);
        const items = await this.scanRules(scopeInput === 'project' ? 'project' : 'global', projectRoot, workspace);
        const item = items.find(candidate => candidate.id === id);
        if (item === undefined)
            throw new Error('Rule not found. Refresh the list.');
        return { item, workspace, projectRoot };
    }
    async read(request, workspaceInput = null) {
        if (request.id.startsWith('skill:')) {
            const { item } = await this.locateSkill(request.scope, workspaceInput, request.id);
            try {
                const content = await readFile(item.path, 'utf8');
                return { id: item.id, kind: 'skill', exists: true, content, revision: hashText(content) };
            }
            catch {
                return { id: item.id, kind: 'skill', exists: false, content: '', revision: null };
            }
        }
        if (request.id.startsWith('rule:')) {
            const { item } = await this.locateRule(request.scope, workspaceInput, request.id);
            if (!item.exists)
                return { id: item.id, kind: 'rule', exists: false, content: '', revision: null };
            const content = await readFile(item.path, 'utf8');
            return { id: item.id, kind: 'rule', exists: true, content, revision: hashText(content) };
        }
        throw new Error('Unknown item');
    }
    async saveSkill(request, workspaceInput = null) {
        const { item, root } = await this.locateSkill(request.scope, workspaceInput, request.id);
        if (!item.editable)
            throw new Error('This skill is read-only');
        if (!item.valid)
            throw new Error('Invalid skills cannot be edited in the form; fix the file first');
        if (typeof request.description !== 'string' || request.description.trim() === '')
            throw new Error('Description is required');
        const current = await readFile(item.path, 'utf8');
        if (hashText(current) !== request.expectedRevision)
            throw new Error('The file changed on disk. Reload before saving.');
        const parsed = parseSkillSource(current, item.name);
        if (parsed.issues.length > 0)
            throw new Error('The skill is invalid. Reload before saving.');
        const next = renderSkill(parsed, {
            name: parsed.name,
            description: request.description,
            whenToUse: typeof request.whenToUse === 'string' ? request.whenToUse : '',
            userInvocable: request.userInvocable !== false,
            modelInvocable: request.modelInvocable !== false,
            body: typeof request.body === 'string' ? request.body : '',
        });
        const check = parseSkillSource(next, parsed.name);
        if (check.issues.length > 0)
            throw new Error(check.issues.join('; '));
        await assertInside(root.path, item.path);
        await writeAtomic(item.path, next);
        return { id: item.id, revision: hashText(next) };
    }
    async createSkill(request, workspaceInput = null) {
        const { scope, projectRoot } = await this.scopeContext(request.scope, workspaceInput);
        const name = typeof request.name === 'string' ? request.name.trim() : '';
        if (!isSkillName(name))
            throw new Error('Skill name must be lowercase kebab-case');
        if (typeof request.description !== 'string' || request.description.trim() === '')
            throw new Error('Description is required');
        const view = await this.list({ scope }, workspaceInput);
        if (view.skills.some(skill => skill.valid && skill.name === name))
            throw new Error(`A skill named "${name}" already exists in this scope`);
        const rootPath = scope === 'project' ? path.join(projectRoot ?? '', '.dsh', 'skills') : path.join(this.env.dshHome, 'skills');
        const filePath = path.join(rootPath, name, 'SKILL.md');
        if (await exists(filePath))
            throw new Error(`A skill named "${name}" already exists in this scope`);
        const body = typeof request.body === 'string' ? request.body : '';
        const parsed = {
            data: {},
            body,
            name,
            description: request.description,
            whenToUse: typeof request.whenToUse === 'string' ? request.whenToUse : '',
            flags: { userInvocable: request.userInvocable !== false, modelInvocable: request.modelInvocable !== false },
            issues: [],
        };
        const content = renderSkill(parsed, {
            name,
            description: request.description,
            whenToUse: parsed.whenToUse,
            userInvocable: parsed.flags.userInvocable,
            modelInvocable: parsed.flags.modelInvocable,
            body,
        });
        const check = parseSkillSource(content, name);
        if (check.issues.length > 0)
            throw new Error(check.issues.join('; '));
        await assertInside(rootPath, filePath);
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeAtomic(filePath, content);
        return { id: itemId('skill', filePath), revision: hashText(content) };
    }
    async saveRule(request, workspaceInput = null) {
        const { item, workspace, projectRoot } = await this.locateRule(request.scope, workspaceInput, request.id);
        if (!item.editable)
            throw new Error('This rule is read-only');
        if (typeof request.content !== 'string')
            throw new Error('Rule content must be text');
        if (Buffer.byteLength(request.content, 'utf8') > MAX_EDITABLE_BYTES)
            throw new Error('Rule is too large for the editor');
        if (item.exists) {
            const current = await readFile(item.path, 'utf8');
            if (request.expectedRevision === null || hashText(current) !== request.expectedRevision) {
                throw new Error('The file changed on disk. Reload before saving.');
            }
        }
        else if (request.expectedRevision !== null) {
            throw new Error('The file changed on disk. Reload before saving.');
        }
        await this.assertManagedRule(item, workspace, projectRoot);
        await writeAtomic(item.path, request.content);
        return { id: item.id, revision: hashText(request.content) };
    }
    async assertManagedRule(item, workspace, projectRoot) {
        if (item.scope === 'global') {
            const allowed = [path.join(this.env.dshHome, 'AGENTS.md'), path.join(this.env.agentsHome, 'AGENTS.md')];
            if (!allowed.some(candidate => path.resolve(candidate) === path.resolve(item.path)))
                throw new Error('Not a managed global rule file');
            if (!isInside(path.resolve(this.env.dshHome), path.resolve(item.path))
                && !isInside(path.resolve(this.env.agentsHome), path.resolve(item.path)))
                throw new Error('Rule path escapes its root');
            await assertInside(path.dirname(item.path), item.path);
            return;
        }
        if (projectRoot === null || workspace === null)
            throw new Error('Workspace is required for a project rule');
        if (!isInside(path.resolve(projectRoot), path.resolve(item.path)))
            throw new Error('Rule path escapes the project');
        const name = path.basename(item.path);
        if (![...DEFAULT_INSTRUCTION_FILES, ...DEFAULT_LOCAL_INSTRUCTION_FILES].includes(name))
            throw new Error('Not a managed project rule file');
        await assertInside(projectRoot, item.path);
    }
    async deleteItem(request, workspaceInput = null) {
        if (request.id.startsWith('skill:')) {
            const { item, root } = await this.locateSkill(request.scope, workspaceInput, request.id);
            if (!item.editable)
                throw new Error('This skill is read-only');
            const current = await readFile(item.path, 'utf8');
            if (hashText(current) !== request.expectedRevision)
                throw new Error('The file changed on disk. Reload before deleting.');
            const target = item.format === 'directory' ? path.dirname(item.path) : item.path;
            await assertInside(root.path, target);
            if (item.format === 'directory')
                await rm(target, { recursive: true, force: false });
            else
                await unlink(target);
            return { id: item.id, revision: '' };
        }
        if (request.id.startsWith('rule:')) {
            const { item, workspace, projectRoot } = await this.locateRule(request.scope, workspaceInput, request.id);
            if (!item.exists)
                throw new Error('Rule does not exist');
            const current = await readFile(item.path, 'utf8');
            if (hashText(current) !== request.expectedRevision)
                throw new Error('The file changed on disk. Reload before deleting.');
            await this.assertManagedRule(item, workspace, projectRoot);
            await unlink(item.path);
            return { id: item.id, revision: '' };
        }
        throw new Error('Unknown item');
    }
}
//# sourceMappingURL=store.js.map