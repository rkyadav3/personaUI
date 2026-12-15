# support/tools

Local test, browser-fixture, folder-guide, and integrity-check tools. These scripts are not part of the production application.

This folder is outside the production deployment root.

## Files

| File | Purpose |
| --- | --- |
| [check-structure.mjs](check-structure.mjs) | Checks retained-file hashes, production boundaries, source reachability, and browser-fixture compilation. |
| [generate-supabase-install.mjs](generate-supabase-install.mjs) | Combines every source SQL script in dependency order into the self-contained fresh database installer; --check detects stale output. |
| [paths.mjs](paths.mjs) | Portable project/support paths and application package resolution. |
| [resolve-project.mjs](resolve-project.mjs) | Support-process import hook that shares application packages while resolving the test database from support/. |
| [run-tests.mjs](run-tests.mjs) | Runs the preserved Node test suite from project/ with optional focused coverage. |
| [serve-fixtures.mjs](serve-fixtures.mjs) | Starts an isolated local Vite server for mocked browser fixtures. |
| [update-guides.mjs](update-guides.mjs) | Regenerates per-folder FILES.md guides without placing Markdown in project/. |

Regenerate folder guides from support/ with `npm run docs:folders`.
