// A short review for the person signing off a workflow change.
import { fileURLToPath } from 'node:url';
import { readWorkflow } from '../src/reader.js';
import { diffWorkflows } from '../src/diff.js';

const sample = version => fileURLToPath(new URL(`../sample/${version}.json`, import.meta.url));
const label = value => String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
const state = value => typeof value !== 'boolean' ? 'unspecified' : value ? 'active' : 'inactive';

function brief(diff) {
  if (diff.identical) return ['No differences after normalization.'];
  const lines = ['REVIEW | The exports differ.'];
  for (const change of diff.workflowChanges) {
    if (change.path === 'active') lines.push(`Status: ${state(change.before)} to ${state(change.after)}.`);
  }
  for (const node of diff.removedNodes) {
    lines.push(`Removed: ${label(node.name)}`);
    if (node.type === 'n8n-nodes-base.slack') lines.push('Check whether anyone still needs this Slack step.');
  }
  for (const node of diff.addedNodes) lines.push(`Added: ${label(node.name)}`);
  for (const change of diff.renamed) lines.push(`Renamed: ${label(change.from)} to ${label(change.to)}`);
  for (const group of diff.parameterChanges) lines.push(`Settings changed: ${label(group.node)} (${group.changes.length})`);
  const counts = diff.summary;
  lines.push(`Connection changes: ${counts.connectionChanges} | Workflow changes: ${counts.workflowChanges} | Layout moves: ${counts.positionMoves}`);
  lines.push('Check the full comparison before switching anything on.');
  return lines;
}

try {
  const paths = process.argv.slice(2);
  if (paths.length === 0) paths.push(sample('before'), sample('after'));
  if (paths.length !== 2) throw new Error('Expected two files');
  const diff = diffWorkflows(readWorkflow(paths[0]), readWorkflow(paths[1]));
  console.log(brief(diff).join('\n'));
  process.exitCode = diff.identical ? 0 : 1;
} catch {
  console.error('Usage: node examples/review-brief.js [before.json after.json]. Supply two readable n8n exports.');
  process.exitCode = 2;
}
