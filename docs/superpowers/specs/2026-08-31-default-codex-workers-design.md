# Default Codex Workers Design

## Goal

Make this Munder installation use Codex by default and prevent an ephemeral worker from launching the wrong CLI when its spawn request names a provider but omits `command`.

The user's shell alias and Claude/CCS setup remain untouched.

## Root cause

The Pam request specified `provider: "codex"` but did not specify `command`. `buildWorkerLaunch` therefore inherited the global `defaultCommand`, which was `claude`. Provider inference still honored the explicit Codex provider, so Munder passed Codex-specific arguments, including `app-server daemon start`, to the Claude executable. Claude rejected those three arguments and the worker exited immediately.

## Considered approaches

1. Require every orchestrator-authored request to include `command`. This is an immediate workaround but leaves a brittle API and allows the same mismatch to recur.
2. Change only the global default command to `codex`. This fixes this machine's current requests but does not fix explicit non-default providers such as Gemini or OpenCode.
3. Make fallback command selection provider-aware, and set this installation's default to Codex. This fixes the invariant and meets the local preference. This is the selected approach.

## Behavior

`buildWorkerLaunch` selects its base command in this order:

1. A non-empty request `command` wins.
2. Otherwise, a valid explicit request `provider` selects that provider's preset executable, such as `codex` for Codex.
3. Otherwise, the configured global `defaultCommand` is used.
4. The existing `claude` fallback remains only for installations with neither a request choice nor a configured default.

The app's local persisted `defaultCommand` will be changed to `codex`, so requests with no engine choice also use Codex on this machine. Existing explicit commands continue to work unchanged.

## Validation

- Add a regression test proving `{ requestProvider: "codex", defaultCommand: "claude" }` launches `codex`.
- Verify an explicit request command still overrides the provider-derived fallback.
- Verify an unspecified provider still inherits the configured default command.
- Run the worker-launch test file and the relevant broader test command.
- Requeue the failed Pam request and verify that its recorded command is Codex and that the worker remains live long enough to receive the task.

## Boundaries

- Do not edit `.zshrc`, the `codex` alias, Claude, or CCS configuration.
- Do not globally replace Claude defaults for other users in source defaults; only make provider selection correct and update this installation's persisted setting.
- Do not change Pam's research objective.
