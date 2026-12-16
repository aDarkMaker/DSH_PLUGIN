# DSH plugin collection

Three independent plugins for DeepSeek Harness `0.3.0-rc.3`:

| Package | What it does |
| --- | --- |
| [`@adarkmaker/dsh-plugin-git-workspace`](packages/git-workspace/docs/README.md) | Adds **open from URL** to the existing Add workspace chooser (alongside **Local**): paste a URL, choose a destination, clone, and open the official workspace flow. |
| [`@adarkmaker/dsh-plugin-profile-skin`](packages/profile-skin/docs/README.md) | Adds a **Profile skin** page to Settings and swaps the signed-in lower-left account launcher for a local nickname and avatar, with an optional custom app background. |
| [`@adarkmaker/dsh-plugin-markdown-input`](packages/markdown-input/docs/README.md) | Replaces the plain-text surface of the official composer with a rich Markdown editor while keeping the official controls and command menu. |

In DSH's Plugins page the three titles are **Git Init**, **MarkDown Input**, and **Oh-my-DSH**.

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

`bun run build` compiles Host TypeScript into `lib/`, bundles Client entry points into the lazy-CJS `window.__ModuleLoader__.load(...)` format, and generates Typert Remote client/host artifacts for the two Remote packages. `lib/` is rebuilt in place; rebuild again after changing a source file.

`packages/typert-protocol` is a private build-time facade of DSH's MIT-licensed Typert protocol package. The generator only recognizes `Remote` / `TypertRemoteService` declarations from a workspace package with that exact name. It is not a plugin and must not be installed into DSH. Runtime peers still resolve the real `@deepseek-ai/dsh-typert-protocol` from DSH; see [packages/typert-protocol/README.md](packages/typert-protocol/README.md).

## Install in DSH

Install each `packages/<name>` directory through DSH's plugin manager as a local package. On this machine they were linked into `~/.dsh/profiles/desktop`; linked plugins resolve their built files from this checkout. After rebuilding a package, re-enable or reload its plugin entry so the updated Host and Client halves are picked up.

The three manifests also support normal bundle publishing. Built files required by `exports` are listed in each package's `files`; the `lib/` directory is intentionally not gitignored so it can be included in a checkout or packed bundle.

## Markdown input integration

The Markdown plugin keeps the official composer bar registered and only replaces its plain-text surface. It adds an entry to `conversation.input.overlay`, hides the official DraftEditor's DOM, and portals a Lexical Markdown editor into the same composer card. Because the official bar stays mounted, its model selector, permission and Plan controls, attachments, command/mention overlays, activity and dock entries, ContextMeter, stats pills, send/stop controls, file picker, and plugin contributions remain live.

Typing `/` or `@` keeps the draft and focus in the custom editor while the official trigger controller opens its menu. The plugin borrows the official bar's keyboard, trigger, intake, and observable seats; Enter, menu arbitration, space adjudication, history recall, upload gating, and queue steering follow the official path. Reference occurrences and a leading command claim are retained through `DraftSnapshot` when edits keep their spans valid. There is no composer fallback or return pill.

## Local data and cleanup

- Profile skin state: `~/.dsh/plugin-data/profile-skin/skin.json`, plus at most one `avatar-*.png|jpg|webp` file (256 × 256, written by the Client after resizing) and one `background-*.webp` file (up to 1920 px on its longest edge). Files use user-only permissions; nothing is sent to an account service. The Settings page is one compact avatar/nickname/enabled card with no built-in avatar set; below it is a full-width, proportional background preview with Add/Change/Remove, and a Reset that clears all personalization.
- Git workspaces clone through `git clone` into a unique `.dsh-git-import-<uuid>` sibling and rename on success; staging directories are removed on every exit path.
- The Markdown input plugin has no Host storage and no Remote API.
- The profile background uses one fixed `.gps-background-layer` containing a single `object-fit: cover` image; its theme override makes the centre and sidebar surfaces transparent so the image shows behind the app.

## Verification

The repository test suite has 25 passing tests across URL parsing, cloning, Git progress parsing, profile storage, background gating/lifecycle, the Client store, Markdown round-tripping, and reference-span syncing. DSH `0.3.0-rc.3` was also exercised in the live desktop profile: the compact Add workspace dropdown (now **Local** / **open from URL**) and clone flow, its streaming progress bar and Back/validation behavior, the Profile skin avatar/nickname/background flow, the single fixed cover background layer, the full-width stats dock, and the Markdown editor's slash and `@` menus with the official controls remaining mounted. Temporary fixtures were removed after verification. See each package's `docs/README.md` for specifics.

## Repository layout

```text
packages/
  git-workspace/        Host Remote + Client directory-flow replacements
  profile-skin/         Host Remote + Client Settings page/launcher replacement
  markdown-input/       Client-only composer replacement
  typert-protocol/      private generator-facing facade
scripts/
  build.ts              Host emit, Typert artifact emit, Client bundle
  typecheck.ts          per-package Host/Client typecheck programs
  ts-program.ts         shared TypeScript program helpers
```

Git history operations are intentionally left for the repository owner. Use normal `git status`, `git add`, `git commit`, and `git push` commands when ready to land the checkout.
