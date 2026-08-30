# Alias-Safe CLI PATH Detection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Munder detect and launch real CLI executables from the user's login-shell PATH even when the command name is shadowed by a shell alias.

**Architecture:** Add one pure POSIX PATH scanner to `shellEnv.ts` and reuse it from both setup detection and PTY launch. Keep Windows resolution and existing common-location fallbacks unchanged.

**Tech Stack:** TypeScript, Node.js filesystem/path APIs, Node test runner, Electron Vite

---

### Task 1: Add the regression test and shared PATH resolver

**Files:**
- Create: `test/shell-env-path.test.cjs`
- Modify: `test/command-name-validation.test.cjs`
- Modify: `src/main/shellEnv.ts`
- Modify: `src/main/pty.ts`

- [ ] **Step 1: Write the failing resolver tests**

Create `test/shell-env-path.test.cjs` with temporary executable files and these assertions:

```js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

const { resolveExecutableOnPath } = loadTs('src/main/shellEnv.ts');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'md-cli-path-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function executable(dir, name) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, '#!/bin/sh\nexit 0\n');
  fs.chmodSync(file, 0o755);
  return file;
}

test('finds an executable in an npm-global-style PATH directory', (t) => {
  const home = tempDir(t);
  const bin = path.join(home, '.npm-global', 'bin');
  fs.mkdirSync(bin, { recursive: true });
  const codex = executable(bin, 'codex');
  assert.equal(resolveExecutableOnPath('codex', bin), codex);
});

test('returns the first executable in PATH order', (t) => {
  const first = tempDir(t);
  const second = tempDir(t);
  const expected = executable(first, 'codex');
  executable(second, 'codex');
  assert.equal(resolveExecutableOnPath('codex', [first, second].join(path.delimiter)), expected);
});

test('ignores a non-executable PATH candidate', (t) => {
  const blocked = tempDir(t);
  const usable = tempDir(t);
  fs.writeFileSync(path.join(blocked, 'codex'), 'not executable');
  const expected = executable(usable, 'codex');
  assert.equal(resolveExecutableOnPath('codex', [blocked, usable].join(path.delimiter)), expected);
});

test('returns null for a missing or unsafe command', (t) => {
  const dir = tempDir(t);
  assert.equal(resolveExecutableOnPath('codex', dir), null);
  assert.equal(resolveExecutableOnPath('codex;touch nope', dir), null);
});
```

- [ ] **Step 2: Run the new test and verify RED**

Run:

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" node --test test/shell-env-path.test.cjs
```

Expected: FAIL because `resolveExecutableOnPath` is not exported/implemented.

- [ ] **Step 3: Implement the minimal shared resolver**

In `src/main/shellEnv.ts`, import `accessSync`, `constants`, and `statSync` from `node:fs`, plus `delimiter` and `join` from `node:path`. Add:

```ts
export function resolveExecutableOnPath(command: string, pathValue: string): string | null {
  if (!isSafeCommandName(command) || !pathValue) return null;
  for (const dir of pathValue.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, command);
    try {
      if (!statSync(candidate).isFile()) continue;
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch { /* missing or not executable */ }
  }
  return null;
}
```

Replace the POSIX interactive `which` block in `resolveCommand` with:

```ts
const pathHit = resolveExecutableOnPath(command, userShellPath());
if (pathHit) return pathHit;
```

In `src/main/pty.ts`, import `resolveExecutableOnPath` instead of `captureFromLoginShell` and replace its POSIX interactive `which` block with:

```ts
const pathHit = resolveExecutableOnPath(command, userShellPath());
if (pathHit) return { path: pathHit, found: true };
```

- [ ] **Step 4: Update the resolver wiring regression assertion**

In `test/command-name-validation.test.cjs`, change the PTY source assertion to require the safety guard before `resolveExecutableOnPath(command, userShellPath())`, and assert that `pty.ts` no longer contains `captureFromLoginShell(\`which ${command}\`)`.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run:

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" node --test test/shell-env-path.test.cjs test/command-name-validation.test.cjs
```

Expected: all tests pass with zero failures.

- [ ] **Step 6: Commit the resolver fix**

```bash
git add test/shell-env-path.test.cjs test/command-name-validation.test.cjs src/main/shellEnv.ts src/main/pty.ts
git commit -m "fix: resolve aliased CLIs from login PATH"
```

### Task 2: Verify the full project and live Codex detection

**Files:**
- Modify: `docs/superpowers/plans/2026-08-31-cli-path-detection.md` only to check completed steps

- [ ] **Step 1: Verify the actual Codex path through the production resolver**

Run:

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" node -e "const load=require('./test/load-ts.cjs'); const {resolveCommand}=load('src/main/shellEnv.ts'); const p=resolveCommand('codex'); console.log(p); if(p!=='/Users/rongfneg.frf/.npm-global/bin/codex') process.exit(1)"
```

Expected: `/Users/rongfneg.frf/.npm-global/bin/codex` and exit code 0 while `.zshrc` still contains the alias.

- [ ] **Step 2: Run typechecking**

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run typecheck
```

Expected: exit code 0.

- [ ] **Step 3: Run the complete focused test suite**

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run test:focused
```

Expected: zero failed tests.

- [ ] **Step 4: Start the development app and verify its visible state**

```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run dev
```

Expected: renderer responds at `http://127.0.0.1:5173`, the Electron window is visible, and the onboarding engine picker labels Codex `INSTALLED` rather than `INSTALLS ON FIRST RUN`.

- [ ] **Step 5: Commit the completed plan record**

```bash
git add docs/superpowers/plans/2026-08-31-cli-path-detection.md
git commit -m "docs: record CLI detection verification"
```
