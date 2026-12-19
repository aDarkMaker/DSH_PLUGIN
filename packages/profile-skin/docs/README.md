# Profile skin

## Settings

The **Profile skin** settings page is one compact card: avatar, nickname, and an enabled switch. There is no description, preview, or built-in avatar set.

Below it are two matching cards: **Logo** and **Background**. The Logo card contains only its heading, an enabled switch (off by default) and a two-column brand grid with logo + English name. Claude is the default selection. The available brands are Claude, Cursor, Codex, GitHub Copilot, Gemini CLI, Windsurf, Cline, OpenCode, Zed, Trae, Amp and JetBrains. The grid is disabled until the Logo switch is on.

The avatar button chooses a local PNG, JPEG, or WebP image. The Client center-crops it, resizes it to 256 × 256, and sends a PNG data URL to the Host. The account avatar remains the default. Saving is explicit.

The Save button reserves the width of its longest state label, then cross-fades and slides between **Save**, **Saving…** (with a rotating spinner), and **Saved** (with a drawn check and a short settle animation). The button keeps its layout width, so those text changes no longer push neighboring controls. `prefers-reduced-motion` removes the transitions and animations; a status region announces the saving/saved state to assistive technology.

At the bottom, **Reset** clears all personalization: nickname, custom avatar, background, logo replacement, and the enabled switch. It calls the Host's reset, which also deletes the stored avatar and background files. Reset is disabled when there is nothing saved or unsaved to clear.

The **Background** card sits below the Logo card. Its empty state is an **Add background** area as wide as the card's content. After choosing an image, the same full-width area becomes a proportional preview: width follows the content width and height follows the image's own aspect ratio (the preview is not a fixed-height crop). A **Change** action lets the picker be opened again, and **Remove** sits in the card header. Choosing a background also turns the enabled switch on, so the result is visible after saving. Removing the background turns the switch off when no nickname or custom avatar remains.

## Background image

The background is local and optional. It is applied to the app body behind the columns only while the skin is enabled and an image is present; a background image by itself is enough to enable the skin. Disabling the skin, removing the image, unloading the plugin, or clearing an invalid stored file restores the stock background.

The Background controls live inside the same card surface as the profile and Logo cards, with a full-width Add/Preview area kept inside it.

The Client accepts PNG, JPEG, and WebP, keeps the aspect ratio, scales the longest edge to at most 1920 px, and encodes WebP at decreasing quality/size steps until the data URL fits. The Host requires valid magic bytes and at most 2 MiB, writes a single `background-*.webp|jpg|png` file, and removes the previous file only after the new state is committed. The Client limits the serialized image to 2,750,000 characters.

While a background is active, the plugin installs one `theme.overrideTokens` layer: it makes the base background transparent and the sidebar fill translucent in each color scheme. It also mounts exactly one fixed `.gps-background-layer` element behind the app with one `<img>` stretched to the viewport and `object-fit: cover` (center), plus a light or dark scrim. Using one image element instead of a body background avoids tiling and the browser's default `background-repeat: repeat`. The override, layer, injected stylesheet, and body class are removed by the owning effect on cleanup.

No remote URL fetching, image hot-linking, built-in backgrounds, video, rotation, blur/opacity sliders, or placement controls are included in this version. The file is never sent to an account service.

## Sidebar brand replacement

The Logo feature is independent from the profile-skin `enabled` switch and starts disabled (`brandingEnabled: false`, `brand: 'claude'`). When it is enabled and saved, the Client registers an occupant for the `sidebar.brand.mark` and `sidebar.brand.name` slots at priority -100, shadowing the official brand at priority 0. It renders the selected monochrome logo plus its English name in DSH's existing 24 px sidebar identity row. The same mark is used in the collapsed rail. Disabling the Logo switch, resetting, unloading the plugin, or a failed load unregisters both occupants, so the official DeepSeek mark and wordmark return immediately.

The logos are local static SVG files from [Simple Icons](https://simpleicons.org/) through [Iconify](https://iconify.design/). They use `currentColor`, so they follow the sidebar theme; all names stay in English. No network request is made when a brand is displayed.

## Launcher replacement

Only the lower-left `settings.launcher` entry is replaced, and only when the skin is enabled, the account is signed in without a failed account state, the account profile read succeeds, and a nickname or local avatar is configured. A background-only skin therefore does not replace the launcher, but still applies its background.

While signed out, loading, after an account failure, while disabled, or when the plugin is off, the official account launcher remains in place. The custom launcher opens Settings on the Profile skin page. Account actions such as sign-out remain in the official Account settings section.

## Storage and API

Host storage lives under `~/.dsh/plugin-data/profile-skin` (using `DSH_HOME` when set):

- `skin.json` — versioned, non-secret visual preferences, written through a same-directory temporary file and rename;
- one user-only `avatar-*.png|jpg|webp` file at a time;
- one user-only `background-*.png|jpg|webp` file at a time.

The Host exposes `profileSkin.readSkin()`, `profileSkin.writeSkin(request)`, and `profileSkin.clearSkin()`. Operations are serialized per store. Nicknames are NFC-normalized, trimmed, limited to 32 grapheme clusters, and reject control characters; the avatar must be valid PNG/JPEG/WebP and at most 512 KiB. The Host never fetches images or changes account data.

`SkinSnapshot` carries `backgroundRevision` and `customBackgroundDataUrl`. `SaveSkinRequest` accepts `customBackgroundDataUrl` to replace it and `removeBackground` to clear it.

`SkinSnapshot` also carries `brandingEnabled` and `brand`. `SaveSkinRequest` accepts optional `brandingEnabled` and `brand`; omitted fields preserve the stored value so older Clients can still save. Unknown brand IDs fail with `brand-invalid`; old `skin.json` files without brand fields load as disabled + Claude. Reset returns both fields to their defaults. State file version is 4.

## Limits

- Local appearance only; it does not sync across computers.
- The account avatar is loaded by the browser from the official profile response, with a neutral user glyph if unavailable.
- Built-in/avatar presets are not part of the API or UI. Older local states that named a preset fall back to the official account avatar while keeping their nickname.
- There is no marketplace, downloadable themes, per-window background, or multiple backgrounds. The image uses `cover`, not tiling/original-size placement.
- The wallpaper is implemented with one global theme-token layer and one fixed image layer because DSH has no dedicated background slot; this is the only decoration-related DOM write by this plugin.

## Market notes and design choice

Mainstream IDE appearance plugins fall into two groups:

- **Color themes** such as [One Dark Pro](https://marketplace.visualstudio.com/items?itemName=zhuangtongfa.Material-theme) ship many workbench/syntax-token registrations and named variants (Flat, Darker, Night Flat, Retro, Gnome), and let users tweak workbench/editor tokens in settings. They are declarative, but need a theme registry, switching UI, and a full palette vocabulary. DSH already owns a theme service (`light`/`dark`/`system` plus token overrides), so a second theme marketplace inside a profile-skin add-on would conflict with it.
- **Background-image plugins** such as [VS Code background-cover](https://github.com/KingPlustar/vscode-background-cover) and [IntelliJ IDEA's built-in Background Image](https://www.jetbrains.com/help/idea/setting-background-image.html) add a local or remote picture to the editor/window. Common controls are opacity, placement/tiling, a project-only scope, and clear. background-cover also supports video, auto-rotation, particles, hot reload, multi-window independent images, and fit/blur variants; IntelliJ supports mirror, original-size/tile/fit-width, editor+tool-windows, empty-frame scope, and Clear and Close.

This plugin takes the smallest useful part of the second group for the current profile: one local image, chosen from Settings, visible behind the app with a readable scrim, with replace and remove. That matches the owner's chosen direction (custom background image) without turning the one-card profile page into a theme marketplace. Network URLs, video, rotation, effects, and placement controls are deliberately deferred.

## Verified live

The settings navigation gained **Profile skin**. The compact card was exercised with the existing signed-in profile (account avatar, nickname `OraLan`, and a real PNG upload resized to 256 × 256). The background flow was verified end-to-end: a real 1920 × 1080 JPEG became a 1920 × 1080 WebP file, the preview measured 560 × 315 (the full page content width at its 16:9 ratio), Save wrote the background, and Remove + Save deleted the file again. After the single-image fix, live computed styles showed one `1280 × 704` layer image at `(0, 0)` covering the viewport (`object-fit: cover`), transparent body background, and exactly one `.gps-background-layer`. The `重置`/Reset button and the new background controls rendered in the live settings page. The Host reset path and the background installer/lifecycle are covered by tests.

The Logo follow-up pass showed the **Logo** card with no helper copy, the switch off and the Claude option selected while the brand radios were disabled. After the Host Typert manifest was refreshed, enabling the switch and saving persisted `brandingEnabled: true` and `brand: "claude"` in `skin.json`. Choosing Cursor persisted `brand: "cursor"`, and the sidebar top-left rendered the Cursor mark and English wordmark in place of DeepSeek Harness. The Background section now uses the same card border, fill, radius and padding as the other settings cards.

The Typert loader caches a package's generated Host manifest for the life of the app process. After changing this plugin's Remote request/response types, refresh that loader or restart DSH once before testing the new fields; reloading only the plugin's own client is not enough.
