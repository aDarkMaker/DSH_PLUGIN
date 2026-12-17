# Git workflow

## What is delivered

The plugin adds a workspace-scoped Git panel directly above the profile/settings card at the bottom of the expanded sidebar. It registers a `sidebar.footer.action` list item with id `git-workflow` at order 100. The existing Cordis footer action stays mounted; a rule scoped by `data-git-workflow` makes the footer actions stack vertically, then the Git panel, then the unchanged `sidebar.settings` profile area.

The title row shows the current branch (or `游离 HEAD`), a dirty dot, ahead/behind totals and a collapse chevron. The expanded panel has three tabs:

- **更改**: files grouped as staged, unstaged, untracked and conflicts. A checkbox stages or unstages that file; each group heading has its own **ALL** control for exactly the files in that group (staged → unstage all in the group, other groups → stage all in the group); there is no separate top toolbar. Clicking a file opens a read-only line-numbered unified diff dialog (`Esc` closes it). The commit form accepts a message, supports `⌘/Ctrl+Enter`, and commits only when both a message and staged files exist. Discarding modified or untracked files requires an inline confirmation.
- **分支**: local branches with the current branch first, upstream and ahead/behind information; remote-tracking branches are read-only. Local non-current branches can be switched or merged into the current branch. Merges require explicit confirmation and dirty-working-tree rules are left to Git; conflicts keep the conflict state and expose **中止合并**, never auto-resolve. A branch can be created from the current HEAD and switched to immediately. The same tab has fetch, fast-forward-only pull, push and publish actions; split merge/rebase/push semantics are not guessed.
- **提交图**: a read-only history graph with parent lanes, merge curves, branch/tag/HEAD decorations, subject, author and date. A commit shows its first decoration plus a `+N` chip; clicking the chip opens the complete ref list in a small dialog. It loads 80 commits at a time and offers **加载更多**. The commit time has its own right inset from the row’s hover surface.

The panel can be collapsed to its 33 px title row and expanded again; both directions animate the height over 200 ms. The expanded panel can be resized from its top separator with the pointer or keyboard (`ArrowUp`/`ArrowDown`, `Home`/`End`), clamped to 120–420 px and 45vh; the preference survives reload. Pointer resizing updates one CSS custom property through `requestAnimationFrame` and commits to the store once on pointer-up, instead of re-rendering the file list for every pointer move. Busy/loading status uses the header spinner and a visually hidden live region; it no longer inserts a line that shrinks and reflows the body on every change. With the left sidebar collapsed to the rail, the plugin shows only a branch icon with a dirty dot; clicking it reopens the sidebar instead of drawing the panel in 56 px.

The title row deliberately has no hover background. Its branch glyph is Lucide's `GitBranch` icon via `lucide-react`, with the icon, branch name and dirty dot sharing one 16 px line box. The icon and dirty dot carry a 1 px downward optical offset: an actual 2× pixel check put their centers at 38.5 px while the lowercase branch-name x-height centers at 39 px; before that offset all three differed by up to 2.5 physical px. The Changes commit control uses DSH's primary-button fill/foreground tokens and spans the form width beneath the message field.

## Workspace resolution

The panel follows the currently displayed main Session, using the same public signals as DSH's session/workspace UI:

1. A Session whose `sessions.retainInfo(id).retainedBy.mainView` count is positive identifies its Workspace.
2. Without one, it follows DSH's recent-workspace rule (latest Session `updatedAt`, falling back to Workspace creation time).
3. While a global panel such as Plugins hides the conversation, the last resolved Workspace stays selected instead of jumping.
4. Cached state, requests, errors and pending operations are keyed by `workspaceId`; switching Workspace aborts old reads and increments request generations so stale responses cannot overwrite the new Workspace.

No UI data is shared between repositories. On a Workspace without a Git repository the panel renders a single non-repository state; it does not inspect Sessions' working directories or merge multiple repositories.

## Host boundary

The Host `gitWorkflow` service resolves `workspaceId` only through `workspaceRegistry`. Git runs through an argv-array child process (never a shell) with timeouts, `GIT_TERMINAL_PROMPT=0`, and `GIT_OPTIONAL_LOCKS=0` for reads. A missing executable and non-repository directories become structured states, not thrown exceptions.

Remote methods:

- `snapshot(workspaceId)`: repository root, HEAD, changes, branches, remotes, merge-in-progress and truncation;
- `graph(workspaceId, { skip, limit })`: parent-aware, decorated commit page;
- `diff(workspaceId, { path, mode })`: staged, unstaged or untracked unified diff with additions/deletions and binary/large-file handling;
- `switchBranch`, `createBranch`, `mergeBranch`, `abortMerge`, `stage`, `unstage`, `discard`, `commit`, `fetch`, `pull`, `push`, `publish`.

Status uses `git status --porcelain=v2 -z` so spaces, Unicode, renames, deletions, untracked files and conflicts survive parsing. Graph output uses a field separator and `--topo-order --parents`. File-scoped commands use literal pathspecs; branch names are checked with `git check-ref-format`; user-supplied paths are rejected when absolute or escaping the repository. Diff bytes are capped at 1 MiB, snapshots list at most 500 changes, and output limits report truncation instead of hanging on unbounded logs.

`pull` is `git pull --ff-only`. `push` requires an upstream; `publish` is the explicit action that runs `push --set-upstream` to `origin` (or the first remote). There is no force push.

## Refresh and limits

The panel loads on Workspace selection, on the refresh button, after every action, on window focus, and with a 5-second foreground poll while expanded. The interval pauses when the page is hidden and stops on plugin unload. A detail diff is loaded on demand and aborted when closed or when the Workspace changes.

Not delivered: worktree management, rebase, cherry-pick, reset, stash, branch deletion, conflict editor, multi-repository aggregation and automatic network access. The official DSH files are not modified.

## Verification

Host tests use temporary real repositories to cover snapshot parsing, staged/unstaged/untracked/conflicted states, stage/unstage/commit, branch create/switch, merge conflicts and abort, tracked/untracked discard, graph paging, and publish/fetch/pull/push against a local bare remote. Client tests cover merge-lane geometry, diff line numbers, preference migration/clamping, main-view Workspace resolution, and stale-response cancellation after a Workspace switch.

Run:

```sh
bun run typecheck
bun run build
bun test
```

The plugin requires Git on `PATH`. Host tests create temporary repositories and local bare remotes and remove them after each test; live checks used the current DSH Desktop workspace read-only and a disposable untracked file.

The Desktop `0.3.0-rc.3` pass installed the package and confirmed the expanded dock directly above the profile card. Collapsing reduced it to a 33 px title row; sampled accessibility bounds during the 200 ms transition showed intermediate heights on both collapse and expand. The Changes tab listed the current workspace changes, a changed `README.md` diff opened with `+14 / −5` stats and an `AXTable` of hunk/lines; Escape closed it. The Changes groups show their own **ALL** control; two disposable untracked files were staged individually and then unstaged by the Staged group’s ALL without touching the other untracked paths. The History tab showed the workspace’s own commits and compressed `HEAD -> main` + `+N` refs; clicking the chip opened the full ref dialog including `tag: v4.1.0`, `origin/main` and `origin/HEAD` in JMFM. Selecting JMFM replaced the panel with that workspace’s graph and returning to DSH_PLUGIN restored its changes and branch list. All disposable files were removed. Branch switching, merge/conflict, discard and local-remote publish/fetch/pull/push were covered by the temporary-repository Host tests rather than by mutating this workspace live.
