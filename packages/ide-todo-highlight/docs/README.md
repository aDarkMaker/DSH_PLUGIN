# TODO Highlight

Comment-only TODO, FIXME and annotation highlighting for the DSH IDE.

## Features

- Highlights `TODO`, `FIXME`, `HACK`, `BUG`, `NOTE`, `XXX`, `OPTIMIZE`, `REVIEW`, `WARN`, `WARNING`, `DEPRECATED` and `CHANGED`.
- Matches only inside real comment syntax, not in strings or ordinary identifiers.
- Uses a distinct color for the marker family.

## Usage

Enable the IDE plugin and this plugin in **DSH Plugins**, then reload the IDE. Keywords are highlighted wherever the active language grammar marks the span as a comment.

## Icon attribution

The plugin icon is the upstream [TODO Highlight](https://github.com/wayou/vscode-todo-highlight) extension icon, used under the MIT License. Copyright (c) 2017 Wayou Liu. The full license text is provided in [LICENSE.icon.txt](../LICENSE.icon.txt).
