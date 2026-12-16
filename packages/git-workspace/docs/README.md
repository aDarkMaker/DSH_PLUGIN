# Git workspace import

The three original workspace directory-flow entries are replaced at priority `-1`, leaving the visible workspace header icons untouched. Clicking the existing **+ / Add workspace** opens a short dropdown with two items: **Local** and **open from URL**. It is a compact anchored popover, not a large modal.

- **Local** delegates to the existing official directory browser.
- **open from URL** opens a compact three-field popover: repository address, folder name (auto-filled from the URL), and save location (official directory picker). **Clone** streams progress from the Host Remote and, on success, the new path enters the official workspace creation flow.

Supported addresses include:

```text
https://github.com/owner/repo
https://github.com/owner/repo/tree/main
git@github.com:owner/repo.git
ssh://git@gitlab.com/owner/repo.git
```

Known web pages for GitHub, GitLab, Gitee, and Bitbucket are reduced to their clone root. The suggested folder name comes from the last path segment with a trailing `.git` removed. Only the remote's default branch is cloned.

## Validation and errors

- Addresses must be HTTPS, SSH, or `git@host:path`; local `file:` URLs, unsupported schemes, query/fragment on unknown hosts, embedded credentials, passwords, and whitespace are rejected.
- Folder names are 1–96 characters and reject path separators, control characters, Windows-reserved characters, trailing dots/spaces, and `.`/`..`.
- The parent must be an absolute, existing, writable directory. An existing target is never overwritten.
- Authentication, missing repository, network failures, Git absence, cancellation, and destination conflicts map to short localized messages. Errors are shown inline without a large error card or technical-details panel.
- Clicking **Back** returns to the two-item menu and clears the field's touched state. Leaving an empty URL field no longer raises the invalid-address message; validation appears only after a non-empty blur or an import attempt.
- The operation can be cancelled while cloning; the Git process group is terminated and the staging folder removed.
- While cloning, a progress bar and an accessible `progressbar` value track Git's phases: preparing (counting/compressing), receiving objects, resolving deltas, and updating files. Before the first measurable frame it uses an indeterminate animation. The template starts at the visible clone row and updates live.

## Security properties

- Git is started with an argument array and `shell: false`; the repository URL cannot add shell commands.
- Git runs non-interactively: `GIT_TERMINAL_PROMPT=0`, no interactive credential-manager prompt, and SSH batch mode by default. Existing Git credential helpers and SSH configuration can still be used.
- The plugin never reads, stores, logs, or asks for tokens.
- Clone output goes into `.dsh-git-import-<uuid>` and is renamed to the chosen target only after Git exits successfully. Every path removes the staging directory.
- Target path validation runs on the Host; the Client checks are only feedback.

## Limits

- No branch/commit picker, shallow clone, or submodule toggle.
- Git must be available on `PATH` for the Host process.
- The dropdown anchors to the focused trigger (or the visible Add workspace button); viewport edges clamp it.
- The Host Remote API is `gitWorkspace.cloneFromUrl(request, signal)` plus the streaming `gitWorkspace.cloneFromUrlStream(request, signal)` used by the Client for progress frames.

## Verified live

In the running Desktop profile, the compact flow was opened from Add workspace, an MP42PNG repository address was entered in **open from URL**, and the bar appeared indeterminate before advancing through 9 → 27 → 42 → 85% as Git's stderr reported progress. Cancelling removed the Git process group and staging directory. GitHub HTTPS/SSH transfers from this machine were intermittent for the large transfer, so the end-to-end retry used the same repository through the public `gh-proxy.com` HTTPS mirror in the same form. Its bar advanced 9 → 42 → 85%, then the dialog closed and the `MP42PNG` workspace appeared at the selected parent with the official new-session flow open; `main` was checked out at `127c814…` and `git status` was clean. The temporary workspace, its blank session, and the clone were removed afterwards.
