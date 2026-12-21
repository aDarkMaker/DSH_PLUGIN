# Editor extensions

These equivalent features are six independent DSH plugins. They register against the IDE's generic editor-extension host through `packages/ide/src/client/editor-extension-api.ts`; the IDE core no longer contains their implementations. The references below describe the behavior being mirrored; they are not runtime dependencies.

| Plugin package | Capability | Reference | Implemented behavior |
| --- | --- | --- | --- |
| [`ide-indent-rainbow`](../../ide-indent-rainbow/docs/README.md) | Indent-Rainbow | [oderwat.indent-rainbow](https://marketplace.visualstudio.com/items?itemName=oderwat.indent-rainbow) | Four alternating indent colors, tabs expanded by editor tab size, and a visible marker on indentation that is not a whole tab stop. |
| [`ide-markdown-all-in-one`](../../ide-markdown-all-in-one/docs/README.md) | Markdown All in One | [yzhang.markdown-all-in-one](https://github.com/yzhang-gh/vscode-markdown) | File-header TOC insert/update and table alignment; Enter continues bullet, ordered, and task lists; Mod+B/Mod+I wrap or unwrap bold/italic. |
| [`ide-prettier`](../../ide-prettier/docs/README.md) | Prettier - Code formatter | [esbenp.prettier-vscode](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) | Independent Host service `idePrettier.prettierFormat` using Prettier 3, File > Format button with Shift+Alt+F, parser/config inference from the workspace file path, and an actionable error for unsupported files. |
| [`ide-rainbow-csv`](../../ide-rainbow-csv/docs/README.md) | Rainbow CSV | [mechatroner.rainbow-csv](https://github.com/mechatroner/rainbow_csv) | Comma/tab-separated fields are colored in six cycling column colors; quoted delimiters and doubled quotes stay in one field. Source editor and read-only preview remain separate. |
| [`ide-todo-highlight`](../../ide-todo-highlight/docs/README.md) | TODO Highlight | [wayou.vscode-todo-highlight](https://marketplace.visualstudio.com/items?itemName=wayou.vscode-todo-highlight) | TODO/FIXME/HACK/BUG/NOTE/XXX/OPTIMIZE/REVIEW/WARN/WARNING/DEPRECATED/CHANGED are highlighted only when they occur in comments. |
| [`ide-function-scope-line`](../../ide-function-scope-line/docs/README.md) | Function Scope Line | [405050277.function-scope-line](https://marketplace.visualstudio.com/items?itemName=405050277.function-scope-line) | With the caret anywhere inside a function signature or body, draw a colored inset line on every line from that signature through the matching closing brace (or Python indentation block). Nested functions use the innermost scope; control blocks are ignored. |

## Controls

- `Ctrl+P` / `Cmd+P`: Quick Open; recent files appear first for an empty query.
- With the Markdown plugin enabled: file header `TOC` / `Table`, plus `Enter`, `Ctrl+B`/`Cmd+B`, `Ctrl+I`/`Cmd+I`.
- With the Prettier plugin enabled: file header `Format` or `Shift+Alt+F`.

## Boundaries

- Enable the IDE plugin and any subset of the six extension plugins in DSH Plugins. Each package has its own manifest, locale, icon, docs and tests; installing one does not install the others. There is no VS Code extension host or marketplace download.
- The IDE core only provides a generic contribution registry, editor-extension loading and shared theme classes. Removing an extension plugin removes its decorations, commands and shortcuts from the IDE after reload.
- TODO keywords are a fixed built-in set, not arbitrary regex configuration.
- Markdown support is the commonly used subset listed above, not every command in the reference extension.
- Function Scope Line resolves the innermost enclosing function for every cursor position inside it, including multiline signatures and nested functions.
- Prettier uses its own Host plugin service; after installing or changing it, a full DSH Desktop restart is required for the already-running Host to expose the new RPC.

Verification: `bun run ide:selfcheck` runs IDE tests, typecheck, and build; `bun run ide:bench` prints the current baseline timings.
