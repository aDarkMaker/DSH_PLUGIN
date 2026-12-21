# Markdown composer

## What is delivered

The plugin keeps DSH's official `conversation.composer.bar` in place and adds one entry to its `conversation.input.overlay` child slot. The overlay hides only the official plain-text editor's DOM, inserts a host in its place, and portals a Lexical Markdown editor into that host. The official InputBar stays mounted and owns the rest of the composer.

The official model selector, permission control, Plan control, activity slot, attachment rail, overlays (the slash command menu and reference suggestions), left/right plugin controls, composer dock, ContextMeter, stats pills, toasts, send/stop/retry buttons, native file picker, and dialog behavior therefore all stay live and update from the same official state. The custom editor mirrors the official contenteditable's editable flag, placeholder, and accessible label.

The custom surface is a rich Lexical editor. Typing Markdown syntax formats the document through Lexical shortcuts: `- ` starts a bullet list, `1. ` an ordered list, `# ` a heading, `> ` a quote, and fences start a code block. These block shortcuts also apply at the start of a line opened by `Shift+Enter` in the middle of a paragraph. Bold, italic, strikethrough, inline code, links, task lists, lists, headings, blockquotes, and fenced code blocks round-trip to Markdown used by the official input machine. Markdown-looking pasted text is converted too. There is no formatting toolbar or visible Markdown legend.

## Synchronization

Writing in the editor calls `InputActions.setDraft` with the Markdown projection. A slash, `@`, or any other trigger still goes through the official input-trigger controller, so the official command/mention menu opens above the custom editor. The plugin reports the caret from the Lexical selection to that controller, so triggers follow the actual caret rather than the end of the draft. Inside a fenced code block or a link label it suppresses the slash trigger.

The official slash source drops Host commands that declare an input hint from inline positions, so the plugin registers an additional `/` source for them (for example `/plan` and `/goal`). It reads the Host command catalog for the session, offers matching input-bearing commands at non-leading carets, and leaves leading picks to the official source. Picking one rewrites the draft to `<command> <remaining text>` (whitespace normalized) so the input machine sees the leading command form it already adjudicates on submit. The parsed draft feeds the official input machine and its submit/adjudication path; there is no fallback to the official input surface and no return pill. The official word-boundary rule still applies: a `/` token starts at the beginning of the draft, after whitespace, or after punctuation, not directly after a letter or CJK character.

External state changes (a trigger pick, command chip, restored draft, attachment reference, or cleared submission) are observed through `useInput`. The editor compares that Markdown against its last synchronized value before importing it, so its own typing does not overwrite the official state. Menu arbitration (arrows, Tab, Enter, Escape), limit-space claim adjudication, history recall, queue steering, upload-pending gating, and popup dismissal use the official `ComposerKeyboard` face.

Only a bare **Ctrl+Enter** submits the draft. Plain Enter, Shift+Enter, Cmd+Enter, Alt+Enter, Ctrl+Shift+Enter and other Enter combinations stay in the editor and use Lexical's normal paragraph or line-break editing. An open command/reference menu still consumes Enter to pick its highlighted item, and IME composition is left to the input method. When the agent is busy, Ctrl+Enter still drives the official queue/steer choice.

For an existing draft, edits build a `DraftSnapshot` rather than a bare string: reference occurrences whose clipboard span survives the edit keep their offsets, references whose own text was edited are dropped, and a leading command claim keeps its token. This preserves the official reference/chip semantics while the text surface is custom.

## Sent message rendering

DSH's transcript renders user messages through `conversation.user.text`: by default the plain `text` node is shown verbatim. The plugin registers a lower-priority `text` entry for `conversation.user.text.node` (priority −1000). For interactive message bubbles that entry renders the user's Markdown through a small React renderer: headings, paragraphs with preserved line breaks, ordered/unordered lists, fenced and inline code, blockquotes, rules, strong/emphasis, and http(s)/mailto links. Raw HTML is shown as text.

The same keyed slot is used by queue previews and other non-interactive surfaces; there the renderer falls back to a plain inline span, so the existing single-line ellipsis presentation is unchanged. Session/reference nodes still use their own official renderers because only the `text` key is shadowed. The rest of the official conversation pipeline — stored message text, copying, editing and the model-facing prompt — is untouched; the Markdown source remains the truth.

## Limits

The custom editor does not draw the official decorator chips: a reference appears as its clipboard text and a claimed command as its plain token. The underlying occurrences and claim are retained through the draft snapshot while their spans remain valid. A quote is displayed and sent as its Markdown blockquote text. Reference codec resolution, serialization, and validation still use the official triggers and input machine.

No tables, embedded images, raw HTML rendering, or file upload UI are added by the rich editor; file intake, drag/drop, the attachment rail, and uploads remain the official composer's. Pasting complex HTML uses Lexical's clipboard behavior. The plugin requires DSH `^0.3.0-rc.4` and follows its conversation contracts.

## Live verification

On DSH `0.3.0-rc.3` the official composer stayed mounted with the custom text surface after reload. The visible model selector (`DeepSeek V4.1 Flash 1214`), access-mode control, add/command control, send/stop control, ContextMeter, activity/usage stats, and context dock all rendered. Typing `/` kept focus and the draft in the custom editor and opened the official command menu (file, compact, model, export); Escape closed it without switching surfaces. Picking the Model command opened the official model picker while the draft stayed in the same editor. Typing `@` opened the official file/conversation reference menu in the same editor. The test drafts were cleared and no test message was sent.

The repository suite has 67 passing tests across the plugins. Markdown has 24 tests across five files: transformer round-trips, Markdown detection, reference-span preservation, block shortcuts after soft line breaks, caret-to-Markdown mapping, the inline command source, and transcript Markdown rendering (including the queue preview fallback). After the transcript renderer was added, an earlier Markdown user message in the live DSH conversation rendered as a heading and bullet list instead of raw syntax. The caret mapping and inline slash source are covered by headless Lexical tests plus typecheck/build.
