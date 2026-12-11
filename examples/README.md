# Who gets the order alert now?

A teammate is about to turn on a revised order workflow. You need to know which steps changed before you sign off.

From the repository root, run `node examples/review-brief.js`. No setup, accounts or live workflow are needed. The example reads the two fictional exports under `sample/`.

The workflow switches from inactive to active. The Slack step disappears, and a step named **Log failure** takes its place. Read `sample/after.json`: that step returns an empty list. Its name is not evidence that anyone gets notified.

**Before switching on:** ask who should receive the next alert. Run `node src/cli.js sample/before.json sample/after.json` to inspect the changed connections, URL and timeout.

For your own exports, use `node examples/review-brief.js before.json after.json`. The brief omits parameter values but includes node names. Review those before sharing. Exit codes: `0` no normalized differences, `1` changes to review, `2` invalid input. A difference is not necessarily a bug.
