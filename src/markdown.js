// Labels are the only free text in a report. Keep each on one line and
// withhold obvious links and file names, even if they occur in a label.
function label(name) {
  const text = name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
  if (!text) return '`unnamed step`';
  if (/(?<!<)\/\S|\\\S|\w\.[a-z][a-z0-9]*\b/i.test(text)) return '`label hidden`';

  // Use a longer delimiter than any run inside the span. Padding keeps
  // leading or trailing backticks separate from the delimiter.
  let width = 1;
  for (const [run] of text.matchAll(/`+/g)) width = Math.max(width, run.length + 1);
  if (width === 1) return `\`${text}\``;
  if (width > 80) return '`label hidden`'; // Avoid excessively long delimiters.
  const ticks = '`'.repeat(width);
  return `${ticks} ${text} ${ticks}`;
}

function state(value) {
  if (typeof value !== 'boolean') return 'unspecified';
  return value ? 'active' : 'inactive';
}

// A different branch or execution order can remove and add an edge with
// the same endpoints. Group by the original names, not the display labels.
function routeLines(changes) {
  const routes = new Map();
  for (const { kind, source, target } of changes) {
    const key = JSON.stringify([source, target]);
    if (!routes.has(key)) routes.set(key, { source, target, removed: 0, added: 0 });
    routes.get(key)[kind] += 1;
  }
  const lines = [];
  for (const { source, target, removed, added } of routes.values()) {
    const action = removed && added ? 'Changed' : removed ? 'Removed' : 'Added';
    const counts = removed > 1 || added > 1 ? ` (${removed} removed, ${added} added)` : '';
    lines.push(`- ${action} route: ${label(source)} → ${label(target)}${counts}`);
  }
  return lines;
}

export function renderMarkdown(result, { only, keepVolatile } = {}) {
  const lines = ['## Workflow changes', ''];
  if (only) lines.push(`Scope: ${only} only.`, '');
  if (keepVolatile) lines.push('Includes volatile fields such as IDs.', '');
  if (result.identical) {
    lines.push(only ? 'No differences in the selected scope.' : 'No differences after normalization.');
    return `${lines.join('\n')}\n`;
  }

  const questions = [];
  const activation = result.workflowChanges.find(change => change.path === 'active');
  if (activation) {
    const from = state(activation.before);
    const to = state(activation.after);
    const transition = from === to ? 'state unclear' : `${from} to ${to}`;
    lines.push(`- Activation: ${transition}`);
    questions.push(to === 'unspecified'
      ? 'What should the activation state be?'
      : `Should this workflow be ${to}?`);
  }

  for (const { name, type } of result.removedNodes) {
    const step = label(name);
    lines.push(`- Removed step: ${step}`);
    questions.push(type === 'n8n-nodes-base.slack'
      ? `Who should receive alerts now that ${step} is gone?`
      : `Does anyone still need the work done by ${step}?`);
  }
  for (const { name } of result.addedNodes) {
    const step = label(name);
    lines.push(`- Added step: ${step}`);
    questions.push(`When should ${step} run?`);
  }
  for (const { from, to } of result.renamed) {
    const previous = label(from);
    lines.push(`- Renamed step: ${previous} → ${label(to)}`);
    questions.push(`Do any references to ${previous} need updating?`);
  }

  if (result.connectionChanges.length) {
    for (const line of routeLines(result.connectionChanges)) lines.push(line);
    questions.push('Do the routes send each item to the right steps in the right order?');
  }
  for (const { node, changes } of result.parameterChanges) {
    const count = changes.length;
    const step = label(node);
    // The engine puts duplicate-name notices in their own group at the node root.
    if (changes[0].path === `nodes[${node}]`) {
      lines.push(`- The number of steps named ${step} changed`);
      questions.push(`Which step should use the name ${step}?`);
    } else if (count === 1 && changes[0].path === `nodes[${node}].id`) {
      lines.push(`- ${step}: 1 setting change (ID only)`);
      questions.push(`Was the ID change for ${step} expected?`);
    } else {
      lines.push(`- ${step}: ${count} setting ${count === 1 ? 'change' : 'changes'}`);
      questions.push(`Does ${step} give the expected result with the new settings?`);
    }
  }

  const other = result.workflowChanges.length - (activation ? 1 : 0);
  if (other) {
    lines.push(`- Other workflow edits: ${other}`);
    questions.push('Which workflow details changed, and why?');
  }
  for (const { node } of result.positionMoves) {
    lines.push(`- Layout: ${label(node)} moved`);
  }
  if (result.positionMoves.length && !questions.length) {
    questions.push('Is the new layout easy to follow on the canvas?');
  }

  if (questions.length) {
    lines.push('', '### Review questions', '');
    for (const question of questions) lines.push(`- [ ] ${question}`);
  }
  const { summary } = result;
  if (summary.addedNodes || summary.removedNodes || summary.renamedNodes ||
      summary.parameterChanges || summary.connectionChanges || summary.positionMoves) {
    lines.push('', 'Node labels are visible. Check them before sharing.');
  }
  return `${lines.join('\n')}\n`;
}