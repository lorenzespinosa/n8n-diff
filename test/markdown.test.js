import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.js';
import { diffWorkflows } from '../src/diff.js';
import { renderMarkdown } from '../src/markdown.js';
import { makeNode, makeWorkflow, singleConnection } from './helpers.js';

function report(left, right, options) {
  return renderMarkdown(diffWorkflows(left, right, options), options);
}

const before = fileURLToPath(new URL('../sample/before.json', import.meta.url));
const after = fileURLToPath(new URL('../sample/after.json', import.meta.url));

function cli(...args) {
  let stdout = '';
  let stderr = '';
  const code = run(args, {
    stdout: { write: chunk => { stdout += chunk; } },
    stderr: { write: chunk => { stderr += chunk; } },
  });
  return { code, stdout, stderr };
}

test('both Markdown flag forms report identical exports without a checklist', () => {
  for (const flags of [['--format', 'markdown'], ['--format=markdown']]) {
    const result = cli(before, before, ...flags);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, '## Workflow changes\n\nNo differences after normalization.\n');
    assert.equal(result.stderr, '');
  }
  assert.match(cli('--help').stdout, /--format text\|json\|markdown/);
});

test('Markdown rejects --summary in either order before reading files', () => {
  for (const flags of [['--summary', '--format', 'markdown'], ['--format=markdown', '--summary']]) {
    const result = cli('missing.json', 'another.json', ...flags);
    assert.equal(result.code, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /--summary.*--format markdown/);
  }
});

test('the order review leads with activation and traces each route, without inferring a replacement', () => {
  const result = cli(before, after, '--format', 'markdown');
  assert.equal(result.code, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(cli(before, after, '--format=markdown'), result);
  const { stdout } = result;
  assert.match(stdout, /^## Workflow changes\n\n- Activation: inactive to active\n- Removed step: `Slack alert`\n- Added step: `Log failure`/);
  assert.match(stdout, /Removed route: `Create order` → `Slack alert`/);
  assert.match(stdout, /Added route: `Create order` → `Log failure`/);
  assert.match(stdout, /`Create order`: 2 setting changes/);
  assert.match(stdout, /Layout: `Webhook` moved/);
  assert.match(stdout, /- \[ \] Who .*alerts.*`Slack alert`.*\?/);
  assert.match(stdout, /- \[ \] Should .*active\?/);
  assert.match(stdout, /- \[ \] .*route.*\?/);
  assert.match(stdout, /- \[ \] .*settings.*\?/);
  assert.match(stdout, /labels are visible/i);
  assert.doesNotMatch(stdout, /replac|approved|safe|Other workflow|https?:|5000|\.json|sample\/|\[-160|parameters|timeout|n8n-nodes/);
});

test('reversing the exports changes the questions, not just the labels', () => {
  const { stdout } = cli(after, before, '--format=markdown');
  assert.match(stdout, /Activation: active to inactive/);
  assert.match(stdout, /- \[ \] Should .*inactive\?/);
  assert.match(stdout, /- \[ \] .*`Log failure`.*\?/);
  assert.match(stdout, /Added step: `Slack alert`/);
  assert.doesNotMatch(stdout, /Who .*alerts|Removed step: `Slack alert`/);
});

test('renames and other workflow edits do not imply activation, removal or rerouting', () => {
  const flow = name => makeWorkflow({
    nodes: [makeNode({ name }), makeNode({ name: 'End' })],
    connections: { [name]: singleConnection('End') },
    settings: { active: name === 'Old', privateKey: `private-${name}` },
  });
  const text = report(flow('Old'), flow('New'));
  assert.match(text, /Renamed step: `Old` → `New`/);
  assert.match(text, /Other workflow edits: 2/);
  assert.match(text, /- \[ \] .*references.*`Old`.*\?/);
  assert.doesNotMatch(text, /[Aa]ctiv|Removed|Added|route|private|Layout|alert/);
});

test('scoped reports describe only the requested changes and questions', () => {
  const routes = cli(before, after, '--format=markdown', '--only', 'connections');
  assert.equal(routes.code, 1);
  assert.match(routes.stdout, /Scope: connections only/);
  assert.match(routes.stdout, /Removed route: `Create order` → `Slack alert`/);
  assert.doesNotMatch(routes.stdout, /Activation|step:|Who |Layout|setting/);

  const nodes = cli(before, after, '--format=markdown', '--only=nodes');
  assert.match(nodes.stdout, /Scope: nodes only/);
  assert.match(nodes.stdout, /Layout: `Webhook` moved/);
  assert.doesNotMatch(nodes.stdout, /Activation|route|setting/);
});

test('no changes in scope does not claim the whole workflow is identical', () => {
  const args = ['--format=markdown', '--only=parameters'];
  const result = cli(before, before, ...args);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /No differences in parameters only|No differences in the selected scope/);
  assert.match(result.stdout, /Scope: parameters only/);
  assert.doesNotMatch(result.stdout, /identical|\[ \]/);
  assert.equal(report(makeWorkflow(), makeWorkflow({ active: true }), { only: 'parameters' }), result.stdout);
});

test('--keep-volatile counts node IDs and export edits without exposing them or double-counting activation', () => {
  const result = cli(before, after, '--format=markdown', '--keep-volatile');
  assert.equal(result.code, 1);
  assert.match(result.stdout, /Includes volatile fields/);
  assert.match(result.stdout, /`Create order`: 3 setting changes/);
  assert.match(result.stdout, /`Webhook`: 1 setting change\b/);
  assert.match(result.stdout, /Other workflow edits: 2/);
  assert.doesNotMatch(result.stdout, /2026-|updatedAt|n-9|n-1|v-13|versionId/);
  const scoped = cli(before, after, '--format=markdown', '--keep-volatile', '--only=parameters');
  assert.match(scoped.stdout, /Scope: parameters only/);
  assert.match(scoped.stdout, /Includes volatile fields/);
  assert.doesNotMatch(scoped.stdout, /Activation|Slack|Log failure|Layout|route|Other workflow/);
});

test('missing and non-boolean activation fields are not treated as on or off', () => {
  const removed = report({ active: true }, {});
  assert.match(removed, /Activation: active to unspecified/);
  assert.doesNotMatch(removed, /Should this workflow be|inactive/);
  const added = report({}, { active: false });
  assert.match(added, /Activation: unspecified to inactive/);
  const unknown = report({ active: 'unknown-value' }, { active: 'another-value' });
  assert.match(unknown, /Activation: .*unclear/);
  assert.doesNotMatch(unknown, /-value|inactive| to active/);
});

test('labels stay in one code span even in routes and review questions', () => {
  const name = '`Pay``\r\n- [x] <b>team</b>\u2028@here\u202e`';
  const text = report({}, {
    nodes: [makeNode({ name })],
    connections: { [name]: { privateChannel: [[{ node: '<img onerror=bad>' }]] } },
  });
  const span = '``` `Pay`` - [x] <b>team</b> @here ` ```';
  assert.ok(text.includes(`- Added step: ${span}\n`), text);
  assert.ok(text.includes(`- Added route: ${span} → \`<img onerror=bad>\`\n`));
  assert.ok(text.includes(`- [ ] When should ${span} run?`));
  assert.doesNotMatch(text, /privateChannel|\r|\u2028|\u202e|^- \[x\]/m);
});

test('settings disclose only counts, even with arbitrary keys, credentials and unnamed nodes', () => {
  const node = makeNode({ name: '' });
  const text = report({ nodes: [node] }, { nodes: [{
    ...node, parameters: { 'secret.key': 'https://private.invalid', secretPath: '/secret/path' },
    credentials: { secretType: { id: 'secret-id' } },
  }] });
  assert.match(text, /`unnamed step`: 3 setting changes/);
  assert.doesNotMatch(text, /secret|credentials|https:|private|nodes\[|parameters/);
});

test('obvious URLs and file paths in step labels are withheld, including in questions', () => {
  const names = ['GET https://private.invalid', '/private/orders', 'C:\\private\\orders', 'private.json'];
  const text = report({}, { nodes: names.map(name => makeNode({ name })) });
  assert.doesNotMatch(text, /private|https:|orders|\.json/);
  assert.match(text, /`label hidden`/);
});

test('activation alone does not claim any other edits or visible labels', () => {
  const text = report({ active: false }, { active: true });
  assert.match(text, /inactive to active/);
  assert.doesNotMatch(text, /labels|Other workflow|settings|route|alerts|Layout/);
});

test('same-endpoint routing edits do not look like a lost destination', () => {
  const flow = targets => ({ connections: { Start: { main: [targets.map(node => ({ node }))] } } });
  const text = report(flow(['A', 'B']), flow(['B', 'A']));
  assert.match(text, /Changed route: `Start` → `A`/);
  assert.match(text, /Changed route: `Start` → `B`/);
  assert.match(text, /right order\?/);
  assert.doesNotMatch(text, /Added route|Removed route|Activation|settings/);
});

test('an ID-only change does not suggest testing new behavior', () => {
  const flow = id => makeWorkflow({ nodes: [makeNode({ name: 'Read', id })] });
  const text = report(flow('old'), flow('new'), { keepVolatile: true });
  assert.match(text, /`Read`: 1 setting change \(ID only\)/);
  assert.doesNotMatch(text, /new settings|old|expected result/);
});

test('a duplicate label count is not a setting change', () => {
  const node = makeNode({ name: 'Twin' });
  const text = report({ nodes: [node, node] }, { nodes: [node] });
  assert.match(text, /steps named `Twin` changed/);
  assert.doesNotMatch(text, /setting/);
});

test('layout alone prompts only a canvas question', () => {
  const flow = x => ({ nodes: [makeNode({ name: 'Move', position: [x, 0] })] });
  const text = report(flow(12345), flow(67890));
  assert.match(text, /Layout: `Move` moved/);
  assert.match(text, /- \[ \] .*layout.*\?/);
  assert.doesNotMatch(text, /12345|67890|Activation|route|settings|alerts/);
});

test('input errors return 2 without copying file paths or parser excerpts into Markdown diagnostics', () => {
  for (const file of ['missing-private.json', fileURLToPath(new URL('../README.md', import.meta.url))]) {
    const result = cli(before, file, '--format=markdown');
    assert.equal(result.code, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /n8n-diff: .*workflow/);
    assert.doesNotMatch(result.stderr, /missing-private|README|# n8n-diff|\//);
  }
});
