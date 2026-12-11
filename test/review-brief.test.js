import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const file = path => fileURLToPath(new URL(path, import.meta.url));
const run = (...args) => spawnSync(process.execPath, [file('../examples/review-brief.js'), ...args], { encoding: 'utf8' });
const before = file('../sample/before.json');
const after = file('../sample/after.json');

test('the shipped example flags activation and removal of a notification', () => {
  const { status, stdout } = run();
  assert.match(stdout, /Slack alert/);
  assert.match(stdout, /inactive to active/);
  assert.match(stdout, /Create order/);
  assert.doesNotMatch(stdout, /https:|inst-1|\[240/);
  assert.equal(status, 1);
});

test('review reflects input order, not a fixed script', () => {
  const { status, stdout } = run(after, before);
  assert.equal(status, 1);
  assert.match(stdout, /active to inactive/);
  assert.match(stdout, /Removed: Log failure/);
  assert.doesNotMatch(stdout, /Removed: Slack alert/);
});

test('unchanged, invalid, and incomplete input are distinct', () => {
  assert.equal(run(before, before).status, 0);
  for (const args of [[before], [before, 'missing.json'], [before, before, after]]) {
    const { status, stdout } = run(...args);
    assert.equal(status, 2);
    assert.equal(stdout, '');
  }
});
