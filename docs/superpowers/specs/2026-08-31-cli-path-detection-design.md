# CLI PATH Detection Design

## Problem

Munder Difflin resolves a CLI name by running `which <command>` inside the
user's interactive login shell. Interactive shells expand aliases before the
resolver can inspect the result. For a configuration such as
`alias codex="codex --yolo"`, zsh reports an alias description instead of the
real executable path. Munder then marks Codex as missing even though the binary
is present on the login-shell PATH.

The fallback directory list does not cover every package-manager prefix, so it
cannot reliably recover from the bad `which` result.

## Goal

Detect real CLI executables from the user's login-shell PATH without changing
the user's aliases or shell configuration. Setup-page detection and PTY launch
must agree on the same resolved path.

## Design

Add a shared POSIX PATH resolver in `src/main/shellEnv.ts`. It accepts a safe,
bare command name and a PATH string, scans the directories in PATH order, and
returns the first existing executable file. It does not invoke a shell, so
aliases, functions, and shell startup output cannot affect the result.

`resolveCommand` will obtain the existing fenced login-shell PATH through
`userShellPath()`, call the shared resolver, and retain the current common-path
fallbacks for Finder-launched or unusually configured environments.

The PTY resolver will reuse the same shared PATH resolver rather than perform a
second interactive-shell `which` lookup. Windows keeps its existing `where`
and PATHEXT-specific behavior.

## Safety and Error Handling

- Only names accepted by the existing `isSafeCommandName` guard are searched.
- PATH entries are handled as filesystem paths, never interpolated into shell
  source.
- A candidate must be a regular executable file; directories and non-executable
  files do not count as installed CLIs.
- Empty or missing PATH entries are skipped.
- Resolution failure preserves the current bare-command fallback so existing
  spawn and installer behavior is unchanged.

## Verification

Add focused regression tests that create temporary PATH directories and prove:

1. A real `codex` executable on a synthetic npm-global-style PATH is found even
   when shell aliases are irrelevant to resolution.
2. PATH order selects the first executable.
3. A non-executable file is ignored.
4. A missing command remains unresolved.
5. Existing command-name injection guards continue to pass.

Run the focused resolver tests, the command-name validation tests, typechecking,
and the project's focused test suite. Finally restart the development app and
verify the onboarding tool-status response classifies Codex as `INSTALLED` at
the actual path `/Users/rongfneg.frf/.npm-global/bin/codex`.

## Non-goals

- Changing `.zshrc` or the user's `codex --yolo` alias.
- Installing, upgrading, or replacing Codex.
- Changing provider recommendations, models, or onboarding copy.
- Refactoring Windows command resolution.
