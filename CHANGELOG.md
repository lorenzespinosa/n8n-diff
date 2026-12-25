# Changelog

All notable changes to this project are documented here. The project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-24

### Added
- First release on the npm registry: `npx n8n-diff` and `npm install -g n8n-diff`.
- `--summary` prints only the change counts.
- `--format markdown` writes a review checklist to paste into a pull request.

### Changed
- README: a verified quick start, why the tool exists, limitations, related tools, and support and contact.
- CI runs on Node 18, 20, 22, and 24 with current action versions, and weekly update checks now cover the actions too.

## [0.1.0] - 2026-11-08

### Added
- First release. Compares two exported n8n workflow JSON files after normalizing export noise, and reports added, removed, and renamed nodes, parameter changes, connection changes, position moves, and workflow level changes.
- Text and JSON output, `--keep-volatile`, `--only nodes|connections|parameters`, and exit codes 0, 1, 2.
