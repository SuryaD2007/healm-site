// Secret scanning (README, .gitleaks.toml): the gitleaks config, the pre-commit hook and the secrets:scan
// script are in place. Checks the files only; it never runs gitleaks and needs no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessSync, constants, existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;

test('.gitleaks.toml exists and extends the default rules', () => {
  const file = `${root}.gitleaks.toml`;
  assert.ok(existsSync(file), '.gitleaks.toml is missing');
  assert.match(readFileSync(file, 'utf8'), /useDefault = true/);
});

test('.githooks/pre-commit is an executable sh script that runs gitleaks with --redact', () => {
  const file = `${root}.githooks/pre-commit`;
  assert.ok(existsSync(file), '.githooks/pre-commit is missing');
  assert.doesNotThrow(() => accessSync(file, constants.X_OK), '.githooks/pre-commit is not executable');
  const text = readFileSync(file, 'utf8');
  assert.ok(
    text.startsWith('#!/bin/sh\n') || text.startsWith('#!/usr/bin/env sh\n'),
    'the hook must start with a POSIX sh shebang',
  );
  assert.ok(text.includes('gitleaks'), 'the hook does not run gitleaks');
  assert.ok(text.includes('--redact'), 'the hook does not pass --redact');
});

test('package.json has a secrets:scan script that runs gitleaks with --redact', () => {
  const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
  const script: unknown = pkg.scripts?.['secrets:scan'];
  assert.equal(typeof script, 'string', 'secrets:scan script is missing');
  assert.ok((script as string).includes('gitleaks'));
  assert.ok((script as string).includes('--redact'));
});
