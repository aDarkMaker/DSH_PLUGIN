# Markdown composer

## What is delivered

The plugin keeps DSH's official `conversation.composer.bar` in place and adds one entry to its `conversation.input.overlay` child slot. The overlay hides only the official plain-text editor's DOM, inserts a host in its place, and portals a Lexical Markdown editor into that host. The official InputBar stays mounted and owns the rest of the composer.

The official model selector, permission control, Plan control, activity slot, attachment rail, overlays (the slash command menu and reference suggestions), left/right plugin controls, composer dock, ContextMeter, stats pills, toasts, send/stop/retry buttons, native file picker, and dialog behavior therefore all stay live and update from the same official state. The custom editor mirrors the official contenteditable's editable flag, placeholder, and accessible label.

The custom surface is a rich Lexical editor. Typing Markdown syntax formats the document through Lexical shortcuts: `- ` starts a bullet list, `1. ` an ordered list, `# ` a heading, `> ` a quote, and fences start a code block. Bold, italic, strikethrough, inline code, links, task lists, lists, headings, blockquotes, and fenced code blocks round-trip to Markdown used by the official input machine. Markdown-looking pasted text is converted too. There is no formatting toolbar or visible Markdown legend.

## Synchronization

Writing in the editor calls `InputActions.setDraft` with the Markdown projection. A slash, `@`, or any other trigger still goes through the official input-trigger controller, so the official command/mention menu opens above the custom editor. The parsed draft feeds the official input machine and its submit/adjudication path; there is no fallback to the official input surface and no return pill.

External state changes (a trigger pick, command chip, restored draft, attachment reference, or cleared submission) are observed through `useInput`. The editor compares that Markdown against its last synchronized value before importing it, so its own typing does not overwrite the official state. Enter/Shift+Enter/Cmd+Enter, menu arbitration (arrows, Tab, Enter, Escape), limit-space claim adjudication, history recall, queue steering, Ctrl/Cmd+Enter steer/queue behavior, upload-pending gating, and popup dismissal use the official `ComposerKeyboard` face.

For an existing draft, edits build a `DraftSnapshot` rather than a bare string: reference occurrences whose clipboard span survives the edit keep their offsets, references whose own text was edited are dropped, and a leading command claim keeps its token. This preserves the official reference/chip semantics while the text surface is custom.

## Limits

The custom editor does not draw the official decorator chips: a reference appears as its clipboard text and a claimed command as its plain token. The underlying occurrences and claim are retained through the draft snapshot while their spans remain valid. A quote is displayed and sent as its Markdown blockquote text. Reference codec resolution, serialization, and validation still use the official triggers and input machine.

No tables, embedded images, raw HTML rendering, or file upload UI are added by the rich editor; file intake, drag/drop, the attachment rail, and uploads remain the official composer's. Pasting complex HTML uses Lexical's clipboard behavior. The plugin is pinned to DSH `0.3.0-rc.3` and its conversation contracts.

## Live verification

On DSH `0.3.0-rc.3` the official composer stayed mounted with the custom text surface after reload. The visible model selector (`DeepSeek V4.1 Flash 1214`), access-mode control, add/command control, send/stop control, ContextMeter, activity/usage stats, and context dock all rendered. Typing `/` kept focus and the draft in the custom editor and opened the official command menu (file, compact, model, export); Escape closed it without switching surfaces. Picking the Model command opened the official model picker while the draft stayed in the same editor. Typing `@` opened the official file/conversation reference menu in the same editor. The test drafts were cleared and no test message was sent.

The repository suite has 25 passing tests across the Git, profile, and Markdown plugins. Markdown coverage includes transformer round-trips, Markdown detection, and reference-span preservation through edits.
