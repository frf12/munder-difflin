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
