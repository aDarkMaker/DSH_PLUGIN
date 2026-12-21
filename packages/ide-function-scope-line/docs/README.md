# Function Scope Line

A colored guide from the active function signature to the end of its block in the DSH IDE.

## Features

- Draws an inset guide on every line of the active function while the caret is anywhere inside its signature or body.
- Supports languages with brace-delimited functions, including JavaScript, TypeScript and C-family languages, Rust, Go and Java.
- Supports Python functions through indentation scope.
- Uses the innermost enclosing function when functions are nested.
- Ignores arbitrary control blocks; the signature-line trigger follows the [函数范围线 (Function Scope Line)](https://marketplace.visualstudio.com/items?itemName=405050277.function-scope-line) reference extension.

## Usage

Enable the IDE plugin and this plugin in **DSH Plugins**, then reload the IDE. Place the caret on a function signature or anywhere inside its body; a vertical guide follows the full function block.

## Icon attribution

The plugin icon is the upstream [函数范围线 (Function Scope Line)](https://github.com/405050277/function-scope-line) extension icon, used under the MIT License. Copyright (c) 2026 405050277. The full license text is provided in [LICENSE.icon.txt](../LICENSE.icon.txt).
