# DSH plugin collection

Four independent plugins for DeepSeek Harness `0.3.0-rc.3`:

| Package | What it does |
| --- | --- |
| [`@adarkmaker/dsh-plugin-git-workspace`](packages/git-workspace/docs/README.md) | Adds **open from URL** to the existing Add workspace chooser (alongside **Local**): paste a URL, choose a destination, clone, and open the official workspace flow. |
| [`@adarkmaker/dsh-plugin-profile-skin`](packages/profile-skin/docs/README.md) | Adds a **Profile skin** page to Settings and swaps the signed-in lower-left account launcher for a local nickname and avatar, with an optional custom app background. |
| [`@adarkmaker/dsh-plugin-markdown-input`](packages/markdown-input/docs/README.md) | Replaces the plain-text surface of the official composer with a rich Markdown editor while keeping the official controls and command menu. |
| [`@adarkmaker/dsh-plugin-design-mode`](packages/design-mode/docs/README.md) | Adds **Design Mode** to the existing right-sidebar **Browser** tab: annotate elements, areas, CSS and text on the page you are browsing, then send a structured visual change request with a cropped screenshot. |

In DSH's Plugins page the four titles are **Git Init**, **MarkDown Input**, **Oh-my-DSH**, and **Design Mode**.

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

The four manifests also support normal bundle publishing. Built files required by `exports` are listed in each package's `files`; the `lib/` directory is intentionally not gitignored so it can be included in a checkout or packed bundle.

## Markdown input integration

The Markdown plugin keeps the official composer bar registered and only replaces its plain-text surface. It adds an entry to `conversation.input.overlay`, hides the official DraftEditor's DOM, and portals a Lexical Markdown editor into the same composer card. Because the official bar stays mounted, its model selector, permission and Plan controls, attachments, command/mention overlays, activity and dock entries, ContextMeter, stats pills, send/stop controls, file picker, and plugin contributions remain live.

Typing `/` or `@` keeps the draft and focus in the custom editor while the official trigger controller opens its menu. The plugin borrows the official bar's keyboard, trigger, intake, and observable seats; Enter, menu arbitration, space adjudication, history recall, upload gating, and queue steering follow the official path. Reference occurrences and a leading command claim are retained through `DraftSnapshot` when edits keep their spans valid. There is no composer fallback or return pill. The plugin also reports the real caret to the trigger controller, so the official menus open at the caret; the block shortcuts work on lines opened by `Shift+Enter`; and input-bearing Host commands such as `/plan` and `/goal` are offered before text in the draft and rewritten to the leading command form when picked.

## Design Mode integration

Design Mode is part of the built-in right-sidebar **Browser** tab: it adds no tab type, guide entry, address bar or webview of its own. The plugin shadows the Browser's `sidebar.right.pane.tab` keyed entry and wraps the original `BrowserBody` with an annotation layer that follows the existing webview's bounds. Two icon buttons are appended to the Browser's own address-bar toolbar: viewport size and Annotate. Viewport presets (iPhone, Pixel, iPad, Laptop, Desktop), custom width/height, rotation and a Responsive reset resize the existing webview's CSS viewport so media queries update immediately. On Desktop, Annotate renders the visible page into a frozen screenshot: an in-page `html2canvas` 1.4.1 capture is the primary path, with `webview.capturePage()` as a fallback. A self-contained probe reads the live DOM for the hovered/selected element, drawn region and marks. A note carries the instruction, element briefs (selector, XPath, attributes, computed styles, design tokens, component stack), CSS/text preview edits, drawing bounds and a cropped screenshot. The composer bridge inserts the prompt and uploaded PNGs into the official draft or submits through the official keyboard path. Details and limits are in [`packages/design-mode/docs/README.md`](packages/design-mode/docs/README.md).

## Local dev preview

The terminal and Browser do not auto-navigate to each other: starting `bun dev` / `pnpm dev` in a terminal does not open the Browser. In the right sidebar open **终端**, make sure the prompt is in the project directory (or `cd` there), run the dev command, then open a **浏览器** tab (`Cmd+T` / guide) and paste the complete HTTP URL printed by the server (include `http://`). Try `http://127.0.0.1:PORT/` if `localhost` fails. The Browser needs HTTP(S), not `file://`. Use its viewport icon for mobile sizes and Annotate for design notes. The repository's [Design Mode guide](packages/design-mode/docs/README.md#local-dev-workflow) has the detailed steps and troubleshooting.

## Local data and cleanup

- Profile skin state: `~/.dsh/plugin-data/profile-skin/skin.json`, plus at most one `avatar-*.png|jpg|webp` file (256 × 256, written by the Client after resizing) and one `background-*.webp` file (up to 1920 px on its longest edge). Files use user-only permissions; nothing is sent to an account service. The Settings page is one compact avatar/nickname/enabled card with no built-in avatar set; below it is a full-width, proportional background preview with Add/Change/Remove, and a Reset that clears all personalization.
- Git workspaces clone through `git clone` into a unique `.dsh-git-import-<uuid>` sibling and rename on success; staging directories are removed on every exit path.
- The Markdown input plugin has no Host storage and no Remote API.
- Design Mode has no Host storage and no Remote API. Its probe, CSS/text preview edits and pending notes exist only in the open tab. A note becomes chat draft text plus PNG attachments only when inserted or sent. Screenshots use the vendored `html2canvas` 1.4.1 (MIT; see `packages/design-mode/LICENSE.html2canvas.txt`).
- The profile background uses one fixed `.gps-background-layer` containing a single `object-fit: cover` image; its theme override makes the centre and sidebar surfaces transparent so the image shows behind the app.

## Verification

`bun test` runs 53 passing tests in 10 files: URL parsing, cloning and Git progress, profile storage and background gating, the Client store, Markdown round-tripping and reference-span syncing, line-start block shortcuts after soft line breaks, caret-to-Markdown mapping, inline `/` command rewriting, Design Mode geometry, prompt construction, the chat mailbox, address parsing, and the serialized guest probe in a happy-dom page. `bun run typecheck` and `bun run build` pass.

In the live DSH Desktop `0.3.0-rc.3` profile the built-in Browser tab loaded a local page, showed the viewport and Annotate icons inside its own address-bar toolbar, applied iPhone 14 Pro (page viewport reported 393×852), rotated to 852×393, applied a custom 500×700 size and restored Responsive. Annotate then captured the page with html2canvas, highlighted and keyboard-selected an element, previewed and reset a CSS edit, and inserted a note with a cropped PNG into the official composer draft before clearing the draft without sending. The Browser address bar and toolbar stayed in place. The earlier live pass of the Markdown overlay covered its slash and `@` menus with the official bar mounted; the new soft-line-break shortcuts, caret synchronization and inline command source are currently covered by headless Lexical tests and the build. Temporary fixtures and test servers were removed after verification.

## Repository layout

```text
packages/
  git-workspace/        Host Remote + Client directory-flow replacements
  profile-skin/         Host Remote + Client Settings page/launcher replacement
  markdown-input/       Client-only composer replacement
  design-mode/          Client-only design surface with a vendored html2canvas
  typert-protocol/      private generator-facing facade
scripts/
  build.ts              Host emit, Typert artifact emit, Client bundle
  typecheck.ts          per-package Host/Client typecheck programs
  ts-program.ts         shared TypeScript program helpers
```

Git history operations are intentionally left for the repository owner. Use normal `git status`, `git add`, `git commit`, and `git push` commands when ready to land the checkout.
