# Image Preview

Image Preview is an independent DSH plugin that adds a zoomable image viewer to the right-sidebar file area and the DSH IDE. Once enabled, it handles PNG, JPEG, GIF, WebP, BMP, ICO, SVG and AVIF files through the existing authorized file reads.

## Where it appears

- **Agent window right sidebar:** opens image files from the workspace file tree in a document preview tab. The plugin registers an `extension`-priority document renderer for image suffixes, so it is the default image renderer while the official document preview remains available in the renderer selector and as the fallback when this plugin is disabled.
- **IDE:** opening an image from the Explorer shows the same viewer in the editor stage. The plugin contributes this renderer through the IDE's image-preview contribution API; without the plugin, the IDE keeps its built-in image preview.

## Viewer

- The toolbar shows the file name, pixel dimensions after the image loads, and the byte size.
- **Fit** scales the image down to the available stage without enlarging small images. **Actual size** restores its intrinsic pixel dimensions and lets the stage scroll both axes.
- A checkerboard background makes transparent PNG, WebP, SVG and ICO content visible in light and dark themes.
- Loading, read failures and decode failures have visible states; failed IDE loads offer **Retry**.
- SVG bytes are shown through a Blob URL in an `<img>` element, not injected as HTML or an iframe. SVG scripts therefore do not run and cannot reach the application page.

## Data and limits

The Agent-window renderer consumes the complete bytes supplied by DSH's existing `workspaceFiles.readBytes` path. The IDE renderer uses the existing IDE image-asset endpoint. Both therefore keep the host's workspace authorization and byte-size limits; the plugin adds no Host RPC, filesystem access or persisted data.

The renderer covers these suffixes: `png`, `jpg`, `jpeg`, `gif`, `webp`, `bmp`, `ico`, `svg`, `avif`. SVG remains readable as text because it is not marked binary; other image suffixes omit the plain-text reader choice.

## Install and verify

Install this package directory through DSH's plugin manager. `bun run build` produces the Host stub and client bundle in `lib/`; `bun test packages/ide-image-preview/test packages/ide/test/image-preview-api.test.ts` covers format resolution, both registrations and the fit/actual-size viewer.
