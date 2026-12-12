# n8n-diff

[![CI](https://github.com/lorenzespinosa/n8n-diff/actions/workflows/ci.yml/badge.svg)](https://github.com/lorenzespinosa/n8n-diff/actions/workflows/ci.yml)

A sample order workflow changed. The export contains new IDs and timestamps, but the change I'd ask about first is the missing Slack alert. Who gets notified now?

Compare the [original workflow](sample/before.json) with the [edited version](sample/after.json), or [read the example](#example). n8n-diff shows the removed alert, a new timeout and the switch from inactive to active. It filters out routine export changes by default.

Runs locally with Node.js and no external dependencies.

**[Try the order review](examples/README.md)** with `node examples/review-brief.js`. The sample exits with code 1 because the changes need review.

## Quick start

Needs Node.js 18 or newer and git.

```sh
git clone https://github.com/lorenzespinosa/n8n-diff.git
cd n8n-diff
node src/cli.js sample/before.json sample/after.json
```

The output is the report shown in the [Example](#example) below. Exit code `1` means differences were found.

To compare your own exports without cloning:

```sh
npx github:lorenzespinosa/n8n-diff before.json after.json
```

## Install

```sh
npm install -g github:lorenzespinosa/n8n-diff
```

Install from GitHub as shown. The package is not published to the npm registry.

## Usage

```sh
n8n-diff <before.json> <after.json> [--format text|json|markdown] [--summary] [--keep-volatile] [--only nodes|connections|parameters]
```

To see counts without node names or settings, run this on the bundled exports:

```sh
node src/cli.js sample/before.json sample/after.json --summary --only parameters
```

It prints `Summary: 2 parameter changes` and exits `1`. Omit `--only parameters`
to count all changes, or omit `--summary` to see the details.

### Markdown for a pull request

```sh
node src/cli.js sample/before.json sample/after.json --format markdown
```

Paste the output into a GitHub review. The sample shows which routes changed,
counts two setting changes on `Create order`, and asks who should receive
alerts now that `Slack alert` is gone. It exits `1` because the exports differ.

**Check node labels before sharing.** Markdown omits setting values and field
paths, but labels can contain private information. Use `--summary` instead
for counts without labels. `--format=markdown` also works with `--only` and
`--keep-volatile`. With `--only`, “no differences” applies only to that scope.

### Example

Take two exports of the same workflow. Both files ship in [`sample/`](sample/). The second one moves the Webhook node
on the canvas, points Create order at a v2 endpoint with a timeout, removes
the Slack alert, adds a Code node, rewires the connection, and activates the
workflow. It also carries new version stamps and node ids, which is just
export noise.

`before.json`:

```json
{
  "id": "w-101",
  "name": "Order sync",
  "nodes": [
    { "parameters": { "httpMethod": "POST", "path": "orders" }, "id": "n-1", "name": "Webhook", "type": "n8n-nodes-base.webhook", "typeVersion": 2, "position": [-160, 0] },
    { "parameters": { "url": "https://api.example.com/v1/orders", "options": {} }, "id": "n-2", "name": "Create order", "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2, "position": [240, 0] },
    { "parameters": { "text": "Order created" }, "id": "n-3", "name": "Slack alert", "type": "n8n-nodes-base.slack", "typeVersion": 2.1, "position": [640, 0] }
  ],
  "connections": {
    "Webhook": { "main": [[{ "node": "Create order", "type": "main", "index": 0 }]] },
    "Create order": { "main": [[{ "node": "Slack alert", "type": "main", "index": 0 }]] }
  },
  "pinData": {},
  "active": false,
  "settings": {},
  "versionId": "v-12",
  "meta": { "instanceId": "inst-1" },
  "updatedAt": "2026-01-06T09:00:00.000Z"
}
```

`after.json`:

```json
{
  "id": "w-101",
  "name": "Order sync",
  "nodes": [
    { "parameters": { "httpMethod": "POST", "path": "orders" }, "id": "n-9", "name": "Webhook", "type": "n8n-nodes-base.webhook", "typeVersion": 2, "position": [-200, 0] },
    { "parameters": { "url": "https://api.example.com/v2/orders", "options": { "timeout": 5000 } }, "id": "n-8", "name": "Create order", "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2, "position": [240, 0] },
    { "parameters": { "jsCode": "return [];" }, "id": "n-7", "name": "Log failure", "type": "n8n-nodes-base.code", "typeVersion": 2, "position": [640, 0] }
  ],
  "connections": {
    "Webhook": { "main": [[{ "node": "Create order", "type": "main", "index": 0 }]] },
    "Create order": { "main": [[{ "node": "Log failure", "type": "main", "index": 0 }]] }
  },
  "pinData": {},
  "active": true,
  "settings": {},
  "versionId": "v-13",
  "meta": { "instanceId": "inst-1" },
  "updatedAt": "2026-01-08T14:30:00.000Z"
}
```

Run:

```sh
n8n-diff before.json after.json
```

Output:

```text
Added nodes
  + Log failure (n8n-nodes-base.code)

Removed nodes
  - Slack alert (n8n-nodes-base.slack)

Node: Create order
  + nodes[Create order].parameters.options.timeout = 5000
  - nodes[Create order].parameters.url = "https://api.example.com/v1/orders"
  + nodes[Create order].parameters.url = "https://api.example.com/v2/orders"

Connections
  - connections[Create order].main[0] -> Slack alert
  + connections[Create order].main[0] -> Log failure

Position moves
  * Webhook moved [-160,0] -> [-200,0]

Workflow
  - active = false
  + active = true

Summary: 1 node added, 1 node removed, 2 parameter changes, 2 connection changes, 1 position move, 1 workflow change
```

When both files normalize to the same workflow:

```text
No differences after normalization.

Summary: identical
```

With `--format json` the same report comes back as one JSON object with
`identical`, `renamed`, `addedNodes`, `removedNodes`, `parameterChanges`,
`connectionChanges`, `positionMoves`, `workflowChanges`, and `summary` fields,
which is handy for scripts and editor integrations.

## What gets normalized

By default the comparison drops fields that usually change between exports
even when the workflow itself did not change:

- `id` at workflow and node level
- `updatedAt`
- `versionId`
- `meta.instanceId`
- `pinData` when it is empty

Object keys are sorted recursively and nodes are sorted by name, so key order
and node order in the export never count as a change. Pass `--keep-volatile`
to compare the files exactly as exported.

## How changes are reported

- Added and removed nodes, with node type.
- Renamed nodes: a removed node paired with an added node whose content
  matches everything except the name counts as one rename, and connections
  follow the rename instead of showing churn. A rename plus an edit no longer
  matches that rule, so it shows up as a remove and an add instead.
- Parameter and property changes grouped by node with full paths, for example
  `nodes[HTTP Request].parameters.url` or
  `nodes[HTTP Request].parameters.headers.parameters[0].name`. Node level
  fields such as `type`, `typeVersion`, and `credentials` use the same path
  notation.
- Connection changes, for example `connections[Webhook].main[0] -> Save`.
- Position only moves, reported in their own section so canvas tidy up never
  hides behind parameter edits.
- Workflow level changes such as `name`, `active`, and `settings`.

## Options

- `--format text|json|markdown`: output format, default `text`.
- `--summary`: print just the final line, or `Summary: identical` when nothing
  differs in the selected scope. Exit codes stay the same. Combining it with
  `--format json` or `--format markdown` is an error. For JSON, use the
  report's `summary` field instead.
- `--keep-volatile`: compare volatile fields too, as described above.
- `--only nodes|connections|parameters`: limit the report to one scope. The
  exit code follows the selected scope, so
  `n8n-diff prod.json pr.json --only parameters` exits 0 when parameters are
  untouched even if nodes were added. Position moves count under the `nodes`
  scope.
- `-h, --help`: show usage.
- `--version`: show the version.

## Exit codes

| Code | Meaning |
| ---- | ------- |
| 0 | no differences in the compared scope after normalization |
| 1 | differences found |
| 2 | error, for example bad arguments, an unreadable file, or invalid JSON |

The exit codes make it easy to gate CI on workflow drift:

```sh
n8n-diff exported/baseline.json exported/pull-request.json
```

## Limitations

- Nodes are matched by name. A rename with no other edit is detected; a rename plus an edit shows as a remove and an add.
- Parameter values are compared as data. A Code node or expression that was only reformatted still counts as a change.
- It compares two files. It does not fetch workflows from an n8n instance.
- The list of volatile fields is fixed. `--keep-volatile` turns all of them back on at once.

## Related tools

Part of a small set of n8n tools by the same author. Together they cover a review end to end:

- [n8n-lint](https://github.com/lorenzespinosa/n8n-lint): static checks for one workflow export, built for CI.
- [n8n-audit](https://github.com/lorenzespinosa/n8n-audit): scored health report for a folder of workflows.
- [n8n-diff](https://github.com/lorenzespinosa/n8n-diff): what really changed between two workflow exports (this repo).
- [n8n-antipatterns](https://github.com/lorenzespinosa/n8n-antipatterns): a cited catalog of common workflow mistakes, mapped to n8n-lint rules.

## Development

```sh
npm test
```

The suite uses only `node:test`, so there is nothing to install.

## Support and contact

Built and maintained by Lorenz Leslie Espinosa, IT systems and automation
consultant. For help setting this up, a review of your workflows, or ongoing
support, visit [lorenzespinosa.com](https://lorenzespinosa.com). Please leave
client names and confidential details out of a first message.

## License

MIT, see [LICENSE](LICENSE).
