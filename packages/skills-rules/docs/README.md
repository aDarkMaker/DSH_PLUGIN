# Skills & rules

A sidebar panel that manages project and global **skills**, the `AGENTS.md` / `CLAUDE.md` **rules** that DSH loads automatically, and a read-only explanation of where they come from. It sits in the left global panel directly below **Plugins** and above **Automations**.

The panel edits ordinary files in the places DSH already reads. It adds no rule engine, no database and no generated memory.

## Use

Open **技能与规则** (Skills & rules) in the left sidebar. Pick **全局** (Global) or **项目** (Project) and a workspace, then use one of the three tabs.

### Skills

The list contains file-system skills from the selected scope, ordered by provider precedence:

| Precedence | Source | Path |
| --- | --- | --- |
| 100 | project `.dsh` | `<projectRoot>/.dsh/skills` |
| 200 | project `.agents` | `<projectRoot>/.agents/skills` |
| 400 | user `.dsh` | `$DSH_HOME/skills` |
| 500 | user `.agents` | `<DSH_AGENTS_HOME or ~/.agents>/skills` |
| 600 | bundled (when `DSH_BUNDLED_SKILL_DIR` is set) | that directory, read-only |

A smaller rank wins. If the same skill name exists twice, the higher-priority occurrence is marked as the winner and the other row shows **被覆盖**. Both a directory bundle (`<name>/SKILL.md`) and a flat `<name>.md` file directly inside a root are listed. The project root is the nearest ancestor containing `.git`, falling back to the workspace path.

Selecting a row opens a read view with the skill title, description, invocation choices, optional **何时使用** text and the rendered Markdown body. Choose **编辑** to switch to the structured form for description, `whenToUse`, invocation flags and the raw Markdown body; **取消** returns to the read view. **用户可调用** maps to the absence or falsity of `user-invocable`; **模型可自动调用** is the inverse of `disable-model-invocation`. Both default to on. Only a non-default choice is written to frontmatter. Unknown frontmatter fields are preserved; `yaml` normalizes formatting and comments.

**新建技能** writes `<root>/<name>/SKILL.md` in the highest-priority writable root for the scope: `<projectRoot>/.dsh/skills` for Project and `$DSH_HOME/skills` for Global. Names use the registry grammar: lowercase letters, digits and single hyphen separators. Duplicate names in the same scope are rejected. A new skill is picked up by the existing skill watcher, so `/` candidates can change without restarting DSH. Deleting asks for confirmation and permanently removes the file or its skill directory.

Bundled skills are read-only. Runtime/plugin-injected skills are not listed here; manage their plugins on the Plugins page. Invalid skill frontmatter is listed with diagnostics and can only be viewed/deleted, not written by the structured editor; the Host never overwrites an invalid skill through the form.

### Rules

The Rules tab shows DSH's default instruction chain in load order:

- Global: `$DSH_HOME/AGENTS.md`, then `<DSH_AGENTS_HOME or ~/.agents>/AGENTS.md`.
- Project: from the project root down to the selected workspace, for each directory `AGENTS.md`, `CLAUDE.md`, then the local overlays `AGENTS.local.md`, `CLAUDE.local.md`.

Only existing rule files are listed. **新建规则** opens a small menu of the uncreated candidates for the current scope; picking one opens an empty editor. A rule is a plain Markdown file; the editor no longer repeats instructional copy or load-order explanations. DSH can refresh an edited instruction in the current session after later file activity, but a new session or reload is the dependable boundary.

Create a rule by choosing a candidate from **新建规则**, writing content, and clicking **创建规则**. Existing files support save, revert, and confirmed permanent delete. Edits are stored in the same file; no wrapper or frontmatter is added.

`.cursor/rules`, `.claude/rules` and Windsurf rules are not read by DSH and are not presented as active here. `customSkillDirs`, `maxBytes` and similar low-level plugin settings are not edited in this panel; the Sources tab shows DSH 0.3.0-rc.3 defaults and the Plugins page remains the owner of plugin configuration.

### Sources & config

A read-only explanation of the current scope:

- skill roots with rank, absolute path, existence and read-only state;
- existing rules in load order;
- DSH home, Agents home, bundled skill directory, and default base/local instruction filenames.

**打开插件** selects the existing Plugins main panel. It does not duplicate plugin settings forms.

## Implementation and safety

The Client plugin mounts a `main` panel with key `skills-rules` and registers a `sidebar.panellist` entry with id `skills-rules` and `order: 1`. Existing entries use Plugins `0` and Automations `10`, which puts the new item directly between them. The project workspace menu is a custom listbox rather than a native select. The panel gets its workspace list from the existing client `workspaces` service and its files through the `skillsRules` Typert Remote on the Host; mutations never arrive as arbitrary paths from the renderer.

Host methods are `list`, `read`, `saveSkill`, `createSkill`, `saveRule`, and `deleteItem`. Workspace IDs are resolved with `workspaceRegistry` on the Host. Each listed item carries an opaque ID; the Host re-scans the managed roots for that ID before a write. The Store never accepts a path supplied by the browser.

- Only files directly in managed skill roots are considered; hidden entries are skipped. Rules are restricted to the candidate names above.
- Writes go to a temporary sibling and are renamed into place. A SHA-256 content revision is required for saves/deletes, so a file changed on disk is reported instead of silently overwritten.
- `assertInside` canonicalizes both sides and refuses a skill or rule symlink that leaves its managed root; newly-created skill directories are checked before creation.
- Skill names, required descriptions, frontmatter booleans and the skill schema are validated before serialization. Global rule writes are limited to the two global candidates; project writes must be inside the selected project.
- Rule content is limited to 256 KiB per save. There is still no watcher: the panel reloads after every successful mutation, on the refresh button, and when remounted. Unsaved edits are protected by a confirmation when switching selection, tab, scope or workspace.
- The visible configuration is the documented DSH 0.3.0-rc.4 default root list and file names. It is not a write surface for Cordis/plugin configuration.

## Limitations

- No import from Cursor / Claude / Windsurf; DSH does not load their rule folders.
- No rename, duplicate, drag-reorder or archive UI. Reordering would conflict with the deterministic DSH precedence.
- No hard-enforcement layer and no auto-generated memories.
- Only workspaces already registered with DSH are selectable; the panel does not add arbitrary directories.
- Changes to skill directories rely on the existing `dsh-skill-filesystem` watcher; the panel itself adds no file watcher.

## Tests

`bun test` covers the Host store (`test/store.test.ts`), the pure Client draft shape (`test/skill-draft.test.ts`) and the safe Markdown view renderer (`test/markdown-body.test.tsx`): scope filtering, precedence/shadowing, project-root lookup, rule-chain order, create/edit/delete, frontmatter preservation and flags, duplicate names, invalid skills, conflict detection, and symlink-escape refusal.

The live DSH Desktop `0.3.0-rc.3` check confirmed the new sidebar entry between **插件** and **自动化任务**, global skill listing, Project workspace selection, source page and Plugins transition. In a temporary `.dsh` fixture in the DSH_PLUGIN workspace it created a skill through the dialog, saw the official skill catalog add it, edited its description and turned off model invocation (catalog removed it), then deleted it through the confirmation. It also created a project `AGENTS.md` through Rules, saw the instruction arrive, edited and saved it, then deleted it through the confirmation and saw the instruction removed. All test fixtures were deleted and the editor draft stayed clear. Full verification used `bun run typecheck`, `bun run build`, and `bun test`. A follow-up pass after the compact-view refactor verified the custom workspace listbox, the read-only skill overview and its **编辑** mode, and the slimmer Rules and Sources tabs; `bun test` then ran 67 tests in 14 files.
