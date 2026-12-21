# Prettier - Code formatter

Code formatting with Prettier for the DSH IDE, served by a dedicated Host plugin.

## Features

- A standalone Host service, `idePrettier.prettierFormat`, backed by Prettier 3.
- A **Format** action in the IDE file header and the **Shift+Alt+F** shortcut.
- Uses the workspace file path for parser selection and Prettier configuration lookup.
- Reports formatting errors without overwriting the editor buffer.

## Usage

Enable the IDE plugin and this plugin in **DSH Plugins**, then reload the IDE. The Format action is available for supported JavaScript, TypeScript, JSON, CSS, HTML, Markdown, YAML and GraphQL files.

## Icon attribution

The plugin icon is the upstream [Prettier - Code formatter](https://github.com/prettier/prettier-vscode) extension icon, used under the MIT License. Copyright (c) 2017 Esben Petersen. The full license text is provided in [LICENSE.icon.txt](../LICENSE.icon.txt).
