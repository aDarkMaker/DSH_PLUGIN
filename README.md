# DSH plugin collection

Five independent plugins for DeepSeek Harness `0.3.0-rc.3`:

| Package | What it does |
| --- | --- |
| [`@adarkmaker/dsh-plugin-git-workspace`](packages/git-workspace/docs/README.md) | Adds **open from URL** to the existing Add workspace chooser (alongside **Local**): paste a URL, choose a destination, clone, and open the official workspace flow. |
| [`@adarkmaker/dsh-plugin-profile-skin`](packages/profile-skin/docs/README.md) | Adds a **Profile skin** page to Settings and swaps the signed-in lower-left account launcher for a local nickname and avatar, with an optional custom app background. |
| [`@adarkmaker/dsh-plugin-markdown-input`](packages/markdown-input/docs/README.md) | Replaces the plain-text surface of the official composer with a rich Markdown editor while keeping the official controls and command menu. |
| [`@adarkmaker/dsh-plugin-design-mode`](packages/design-mode/docs/README.md) | Adds **Design Mode** to the existing right-sidebar **Browser** tab: annotate elements, areas, CSS and text on the page you are browsing, then send a structured visual change request with a cropped screenshot. |
| [`@adarkmaker/dsh-plugin-skills-rules`](packages/skills-rules/docs/README.md) | Adds a **Skills & rules** sidebar panel directly below Plugins: manage project and global skills, edit auto-loaded `AGENTS.md` / `CLAUDE.md` rules, and inspect effective sources and defaults. |

In DSH's Plugins page the titles are **Git Init**, **MarkDown Input**, **Oh-my-DSH**, **Design Mode**, and **技能与规则**.

Each package has its own manifest, locale metadata, icon, build output, and tests. Installing one does not install the others.

## Requirements

- DeepSeek Harness `0.3.0-rc.3` — each bundle pins `engines.dsh` to that version.
- Bun 1.3 or newer for building and testing this checkout.
- Git on `PATH` at runtime for the Git workspace plugin.

## Build, check, test

```sh
bun install
bun run build
bun run typecheck
bun test
```

`bun run build` compiles Host TypeScript into `lib/`, bundles Client entry points into the lazy-CJS `window.__ModuleLoader__.load(...)` format, and generates Typert Remote client/host artifacts for the Remote packages. `lib/` is rebuilt in place; rebuild again after changing a source file.

`packages/typert-protocol` is a private build-time facade of DSH's MIT-licensed Typert protocol package. The generator only recognizes `Remote` / `TypertRemoteService` declarations from a workspace package with that exact name. It is not a plugin and must not be installed into DSH. Runtime peers still resolve the real `@deepseek-ai/dsh-typert-protocol` from DSH; see [packages/typert-protocol/README.md](packages/typert-protocol/README.md).

## Install in DSH

Install each `packages/<name>` directory through DSH's plugin manager as a local package. On this machine they were linked into `~/.dsh/profiles/desktop`; linked plugins resolve their built files from this checkout. After rebuilding a package, re-enable or reload its plugin entry so the updated Host and Client halves are picked up.

The five manifests also support normal bundle publishing. Built files required by `exports` are listed in each package's `files`; the `lib/` directory is intentionally not gitignored so it can be included in a checkout or packed bundle.

## Markdown input integration

The Markdown plugin keeps the official composer bar registered and only replaces its plain-text surface. It adds an entry to `conversation.input.overlay`, hides the official DraftEditor's DOM, and portals a Lexical Markdown editor into the same composer card. Because the official bar stays mounted, its model selector, permission and Plan controls, attachments, command/mention overlays, activity and dock entries, ContextMeter, stats pills, send/stop controls, file picker, and plugin contributions remain live.

Typing `/` or `@` keeps the draft and focus in the custom editor while the official trigger controller opens its menu. The plugin borrows the official bar's keyboard, trigger, intake, and observable seats; Enter, menu arbitration, space adjudication, history recall, upload gating, and queue steering follow the official path. Reference occurrences and a leading command claim are retained through `DraftSnapshot` when edits keep their spans valid. There is no composer fallback or return pill. The plugin also reports the real caret to the trigger controller, so the official menus open at the caret; the block shortcuts work on lines opened by `Shift+Enter`; and input-bearing Host commands such as `/plan` and `/goal` are offered before text in the draft and rewritten to the leading command form when picked. It also shadows the `text` key of the official `conversation.user.text.node` renderer: confirmed user bubbles now render the sent Markdown (headings, lists, emphasis, code, links) instead of showing the raw source. The same slot is left as plain single-line text when the surface is non-interactive, so queue previews keep their existing look.

## Design Mode integration

Design Mode is part of the built-in right-sidebar **Browser** tab: it adds no tab type, guide entry, address bar or webview of its own. The plugin shadows the Browser's `sidebar.right.pane.tab` keyed entry and wraps the original `BrowserBody` with an annotation layer that follows the existing webview's bounds. Two icon buttons are appended to the Browser's own address-bar toolbar: viewport size and Annotate. Viewport presets (iPhone, Pixel, iPad, Laptop, Desktop), custom width/height, rotation and a Responsive reset resize the existing webview's CSS viewport so media queries update immediately. On Desktop, Annotate renders the visible page into a frozen screenshot: an in-page `html2canvas` 1.4.1 capture is the primary path, with `webview.capturePage()` as a fallback. A self-contained probe reads the live DOM for the hovered/selected element, drawn region and marks. A note carries the instruction, element briefs (selector, XPath, attributes, computed styles, design tokens, component stack), CSS/text preview edits, drawing bounds and a cropped screenshot. The composer bridge inserts the prompt and uploaded PNGs into the official draft or submits through the official keyboard path. Details and limits are in [`packages/design-mode/docs/README.md`](packages/design-mode/docs/README.md).

## Skills & rules integration

The new **技能与规则** (Skills & rules) entry is registered in `sidebar.panellist` with `order: 1` — after Plugins (`0`) and before Automations (`10`) — and owns the `main` panel keyed `skills-rules`. It reads the existing `workspaces` list for the Project scope. The Client calls a `skillsRules` Typert Remote; the Host resolves workspace IDs through `workspaceRegistry` and scans the same skill roots and instruction candidates DSH already uses.

- **Skills** lists the project `.dsh/skills` (100), project `.agents/skills` (200), user `$DSH_HOME/skills` (400), user Agents `skills` (500) and optional bundled (600, read-only) roots. A lower rank wins same-name precedence; shadowed rows stay visible. Selecting a skill shows a structured read view (title, description, invocation/source line, optional **何时使用**, rendered Markdown). **编辑** switches to the form for description, `whenToUse`, both invocation flags and the raw Markdown body. New skills use the highest-priority writable root for the scope; deleting removes that skill's file/directory after confirmation. Bundled/runtime-injected skills are not editable here.
- **Rules** lists the global `$DSH_HOME/AGENTS.md` → Agents-home `AGENTS.md` chain and the project chain from the nearest `.git` root down to the workspace: `AGENTS.md`, `CLAUDE.md`, then `AGENTS.local.md`, `CLAUDE.local.md`. Only existing files are listed; **新建规则** lists uncreated candidates and opens an empty editor for the picked one. Existing files edit as raw Markdown. These are automatically loaded instructions, not hard permissions.
- **Sources & config** is read-only: rank/path/existence for skill roots, the active rule order, DSH/Agents homes, bundled directory and default filenames. Low-level `customSkillDirs`, `maxBytes` or custom candidate configuration stays on the existing Plugins page; the new panel links there. The workspace dropdown is a custom listbox menu with outside-click/Escape dismissal, not a native select; both scope tabs use the same compact data view without explanatory filler.

Host writes use opaque IDs (never renderer-supplied paths), expected-revision checks with SHA-256, atomic rename, symlink-root checks, skill-name and frontmatter validation, and restriction to managed rule candidates. Invalid skills are viewable as diagnostics but never overwritten by the form. The panel has no new database or watcher; it re-reads after each mutation and refresh, and confirms before discarding dirty edits when switching selection/scope/tab/workspace. Details and limits: [`packages/skills-rules/docs/README.md`](packages/skills-rules/docs/README.md).

## Local dev preview

The terminal and Browser do not auto-navigate to each other: starting `bun dev` / `pnpm dev` in a terminal does not open the Browser. In the right sidebar open **终端**, make sure the prompt is in the project directory (or `cd` there), run the dev command, then open a **浏览器** tab (`Cmd+T` / guide) and paste the complete HTTP URL printed by the server (include `http://`). Try `http://127.0.0.1:PORT/` if `localhost` fails. The Browser needs HTTP(S), not `file://`. Use its viewport icon for mobile sizes and Annotate for design notes. The repository's [Design Mode guide](packages/design-mode/docs/README.md#local-dev-workflow) has the detailed steps and troubleshooting.

## Local data and cleanup

- Profile skin state: `~/.dsh/plugin-data/profile-skin/skin.json`, plus at most one `avatar-*.png|jpg|webp` file (256 × 256, written by the Client after resizing) and one `background-*.webp` file (up to 1920 px on its longest edge). Files use user-only permissions; nothing is sent to an account service. The Settings page is one compact avatar/nickname/enabled card with no built-in avatar set; below it is a full-width, proportional background preview with Add/Change/Remove, and a Reset that clears all personalization.
- Git workspaces clone through `git clone` into a unique `.dsh-git-import-<uuid>` sibling and rename on success; staging directories are removed on every exit path.
- The new Skills & rules plugin stores no copy of its data: skills, rules and their frontmatter are the source files themselves under the paths listed above. Its only state is the in-memory editor draft and the remembered scope/workspace ID in browser localStorage. Its Host Remote validates and writes those files; the Client bundle is plain React and CSS.
- The Markdown input plugin has no Host storage and no Remote API.
- Design Mode has no Host storage and no Remote API. Its probe, CSS/text preview edits and pending notes exist only in the open tab. A note becomes chat draft text plus PNG attachments only when inserted or sent. Screenshots use the vendored `html2canvas` 1.4.1 (MIT; see `packages/design-mode/LICENSE.html2canvas.txt`).
- The profile background uses one fixed `.gps-background-layer` containing a single `object-fit: cover` image; its theme override makes the centre and sidebar surfaces transparent so the image shows behind the app.

## Verification

`bun test` runs 67 passing tests in 14 files: URL parsing, cloning and Git progress, profile storage and background gating, the Client store, Markdown round-tripping and reference-span syncing, line-start block shortcuts after soft line breaks, caret-to-Markdown mapping, inline `/` command rewriting, Design Mode geometry, prompt construction, the chat mailbox, address parsing, and the serialized guest probe in a happy-dom page, plus Skills & rules host-store, editor-draft and Markdown-view tests, and sent-user-message Markdown rendering tests. `bun run typecheck` and `bun run build` pass.

In the live DSH Desktop `0.3.0-rc.3` profile the built-in Browser tab loaded a local page, showed the viewport and Annotate icons inside its own address-bar toolbar, applied iPhone 14 Pro (page viewport reported 393×852), rotated to 852×393, applied a custom 500×700 size and restored Responsive. Annotate then captured the page with html2canvas, highlighted and keyboard-selected an element, previewed and reset a CSS edit, and inserted a note with a cropped PNG into the official composer draft before clearing the draft without sending. The Browser address bar and toolbar stayed in place. The earlier live pass of the Markdown overlay covered its slash and `@` menus with the official bar mounted; the new soft-line-break shortcuts, caret synchronization and inline command source are currently covered by headless Lexical tests and the build. Temporary fixtures and test servers were removed after verification.

The Skills & rules live pass in that same desktop profile checked that the sidebar entry sits directly below **插件** and above **自动化任务**, that the global scope lists the user's actual skill catalog and Project selects the DSH_PLUGIN workspace. It created `skills-rules-smoke` through the dialog (the official `/` catalog picked it up), edited its description, turned off model invocation (the catalog dropped it), and deleted it through the confirmation. It also created a project `AGENTS.md` through Rules, saw the instructions arrive, edited and saved them, then deleted the rule and saw the instructions removed. The Sources tab linked to the Plugins panel. Temporary files and the temporary `.dsh` directory were removed. A follow-up pass after the compact-view refactor verified the custom workspace listbox (outside click/Escape dismissal, switching JMFM ↔ DSH_PLUGIN), the read-only skill overview (titled sections, rendered Markdown, no textarea until **编辑** is pressed), and the slimmer Rules and Sources tabs. The Rules list now contains only existing files; **新建规则** lists uncreated candidates. In the New Skill dialog no placeholder text remains.

## Repository layout

```text
packages/
  git-workspace/        Host Remote + Client directory-flow replacements
  profile-skin/         Host Remote + Client Settings page/launcher replacement
  markdown-input/       Client-only composer replacement
  design-mode/          Browser-integrated design surface with a vendored html2canvas
  skills-rules/         Host Remote + Client sidebar panel for skills and rules
  typert-protocol/      private generator-facing facade
scripts/
  build.ts              Host emit, Typert artifact emit, Client bundle
  typecheck.ts          per-package Host/Client typecheck programs
  ts-program.ts         shared TypeScript program helpers
```

Git history operations are intentionally left for the repository owner. Use normal `git status`, `git add`, `git commit`, and `git push` commands when ready to land the checkout.
