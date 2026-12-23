# Design Mode

A Cursor-style design surface built into DSH's existing **Browser** tab: browse a local app in the right sidebar, mark up the running page, and send the visual intent to the agent.

## Use

1. Open a **Browser** tab (right sidebar guide, or `Cmd+T`) and load an HTTP(S) page. The Browser toolbar and its address bar are unchanged.
2. Once the page loads, two icon buttons appear at the right end of the Browser's own address bar: **Viewport size** (device glyph) and **Annotate** (browser+cursor glyph). Press Annotate, or `Cmd/Ctrl+Shift+D`, to turn the running page into a design surface. The view is frozen from the real webview when that capture is available, and otherwise stays live.
3. Point at an element to highlight it. Click to add it to a note. `Shift` adds more elements to the same note. `↑`/`↓` walk the parent/child chain; `Enter` selects the highlighted element; arrow keys also work when the pointer is not over the page.
4. Use the tool buttons for **Select**, **Draw**, **Rectangle**, **Ellipse**, and **Arrow**. Drag on empty space to box a region. `Shift` locks an axis; `Alt` draws from the centre. `Cmd/Ctrl+Z` removes the last mark.
5. Double-click text inside the selected area to edit it in place (`Enter` saves, `Esc` cancels).
6. Write what should change in the note box. `Enter` sends it; `Shift+Enter` adds a line break. `Cmd/Ctrl+L` inserts the note into the chat input instead; the batch toggle collects several numbered notes and sends them together. `Alt`+click inserts a reference for the clicked element straight into the chat draft.
7. For a single target, open **CSS** to edit one of the computed properties. Changes are previewed live on the page; **Reset** restores the original inline styles. `Cmd/Ctrl+L` and Send keep the CSS/text changes as part of the note.
8. `Esc` closes the note, then leaves annotation mode. `Cmd/Ctrl+Shift+D` also leaves it.

While annotating, the Browser toolbar's address bar, reload and navigation controls stay available. Navigating replaces the working page and leaves annotation mode. Notes waiting in the batch list are kept until they are sent or cleared.

## Viewport presets

The device icon in the address bar opens the viewport panel. It changes the CSS size of the same webview the Browser already owns; media queries respond immediately.

- **Responsive** restores the webview to the full content area.
- Presets: iPhone 14 Pro (393×852), iPhone SE (375×667), Pixel 7 (412×915), iPad mini (768×1024), Laptop (1280×800), Desktop (1440×900).
- Width and height fields accept any custom size for the active webview (120–4000 CSS px). The tick button or Enter applies it; the rotate button swaps width and height.
- A selected device is centered in the content area and gets a subtle frame; when it is taller or wider than the panel, the content area scrolls.
- The toolbar Annotate icon is a toggle: pressed while annotating, and clicking it (or the floating tick icon, `Esc`, or `Cmd/Ctrl+Shift+D`) exits.

This is a layout emulation of the existing webview: window size and media queries change, but user agent, device pixel ratio and touch input are not emulated. The selected size lasts while the Browser tab stays mounted and is not persisted.

## Local dev workflow

The terminal and the Browser are independent: a dev server starting in the terminal does not navigate or open the Browser. The Browser's guide card is the built-in **浏览器** entry (`Cmd+T`).

1. Open a terminal tab in the right sidebar (or your own terminal), move to the project if the prompt is in the wrong directory (`cd /path/to/project`), then start the dev server with the project's command (`bun dev`, `pnpm dev`, `npm run dev`, and so on). Keep it running.
2. Read the local URL printed by the server, usually `http://localhost:5173/` or `http://127.0.0.1:3000/`.
3. Open a Browser tab and paste the **complete** URL into its address bar. Include `http://` — the Browser's address parser does not infer HTTP for bare `localhost:5173`.
4. If `localhost` fails but the server is running, try `http://127.0.0.1:PORT/` (or the LAN address printed as Network). The Browser only accepts HTTP(S); it cannot open `file://` paths.
5. Open the viewport icon to test mobile widths, then press the Annotate icon to attach design notes to the same page. Reloading or navigating exits annotation mode and clears pending notes.

If the terminal is in a project directory but the page shows a 404, check the server's host/port and whether the dev server prints a different Local URL. If the terminal does not stay in the project, use a DSH workspace or `cd` explicitly; that is a terminal working-directory concern, not something the Browser navigates for you.

## How it works

- The plugin is Client-only and adds no tab type, guide entry, address bar or webview of its own. It shadows the built-in Browser's `sidebar.right.pane.tab` keyed-slot entry (priority below the official entry), renders the original `BrowserBody` with the original injection and store, and wraps it with the annotation layer. A portal appends the viewport and Annotate icon buttons to the Browser's existing toolbar `<form>`. The layer tracks the existing webview's bounding box, URL and title from the Browser's own state.
- Viewport presets set inline width/height on that existing webview (and make its parent scroll when needed); the official toolbar, address field, webview lease and navigation state remain untouched.
- Pressing Annotate tries Electron's `webview.capturePage()` first, with a rectangle matching the visible viewport reported by the guest. A successful capture overlays those actual page pixels only over the existing webview area. A capture that times out, fails or returns a partial frame is not displayed: the live webview stays visible under the annotation layer. The vendored `html2canvas` 1.4.1 is used only as a fallback for note-attachment images in that case. Snapshots are retried when layout or CSS preview changes.
- A self-contained probe is injected into the page. It describes an element as plain JSON: tag, id, classes, selected attributes, selector and absolute XPath, box, text, computed styles, geometry-independent inspector values, matching CSS variables, and a best-effort React/Vue/Svelte component stack. All probing is read-only until a CSS or text preview edit is made.
- The Web build's built-in Browser uses an iframe, not a webview; Design Mode therefore stays unavailable there. The built-in Browser plugin and its Desktop browser bridge must stay enabled for annotation to work.
- Each note becomes a structured prompt: running URL, viewport and DPR, the instruction, target element briefs, marked area, drawing bounds, CSS and text edits. The screenshot is cropped around the note's targets and marks, then queued as `design-note-N.png`.
- The bridge drains a per-session mailbox. It uploads the PNGs through the official composer file flow, merges the prompt into the existing draft, and either stops there (`insert`) or submits with the official keyboard path (`send`). Existing draft text and attachments are preserved.
- A note with CSS/text edits says explicitly that these are intended design changes and should be implemented in the source, not left as DOM patches.

## Limits

- **Desktop only for annotation.** The Web build's Browser uses an iframe and cannot read its DOM or capture it. The built-in Browser plugin must be enabled.
- **Viewport emulation is layout-only.** It changes the webview's CSS viewport and media queries. It does not override the user agent, device pixel ratio, touch events or network throttling, and the chosen size is not persisted.
- **Screenshot fidelity.** Design Mode shows the actual webview frame when Electron's viewport capture succeeds. If it fails, the live page remains visible on the design surface, so a DOM re-render is never used as the canvas. Note-attachment images may still use the `html2canvas` fallback, which can miss modern CSS (filters, `backdrop-filter`, advanced masks/gradients, container queries, cross-origin images/fonts), canvas/video, iframes and shadow DOM. The capture covers only the visible viewport; scroll and re-annotate for other parts.
- **Preview edits are temporary.** CSS and text edits are applied to the live DOM for preview only; they are not persisted. Leaving annotation mode, reloading, navigating or closing the tab reverts them.
- **Component names are best effort.** React, Vue and Svelte metadata are inspected heuristically; other frameworks only contribute the generic element brief.
- **No storage.** The plugin adds no Host storage, Remote API or network requests. Notes and screenshots exist only in memory and the chat draft until sent. Disabling the plugin removes the annotation layer from Browser tabs. Chat drafts and uploaded attachments follow DSH's normal handling.
- Voice input uses the browser Web Speech API; availability depends on the environment.

## Live check

In DSH Desktop `0.3.0-rc.3`, after the Browser integration, the built-in Browser tab loaded a local page and showed the viewport and Annotate icons in its own address bar. The iPhone 14 Pro preset changed the live page viewport to 393×852 (media queries followed), rotation produced 852×393, a custom 500×700 size applied, and Responsive restored the full size. Annotate captured the page, highlighted/selected an element, previewed and reset a CSS edit, and inserted a note with a cropped PNG into the official composer draft. The draft was cleared without sending; the Browser's address bar and toolbar stayed in place.

## Tests

`test/design.test.ts` covers geometry, prompt construction, the chat mailbox, address parsing and screenshot source selection. `test/guest.test.ts` installs the serialized probe in a happy-dom page and covers element description, parent/child lookup, area sampling, CSS preview/reset and text edits.

`html2canvas` is included as a vendored client asset; see `LICENSE.html2canvas.txt`.
