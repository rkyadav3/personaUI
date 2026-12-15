# Reorganization verification

Verified locally on 19 November 2026 with Node.js 24.17.0 and npm 11.18.0.

This report records the original folder reorganization. The subsequent single-file database installer and standalone client setup are verified in [fresh installation and client deployment](supabase-install-verification.md), including the expanded 512-test suite.

| Check | Result | Evidence |
| --- | --- | --- |
| Original files retained | PASS — 413/413 | [Migration manifest](migration-manifest.json), [structure check](structure-check.md) |
| Runtime and database contents | PASS — application source and all 23 SQL files retain their original hashes | [Structure check](structure-check.json) |
| Test content preservation | PASS — all 66 changed test/fixture files reconstruct their original hashes when only the path/port edits are reversed | Original hashes in the migration manifest |
| Clean application install | PASS — npm ci --include=dev | Application lockfile; test-only PGlite removed from the application package |
| Clean support install | PASS — npm ci --include=dev | Support lockfile; PGlite version preserved at 0.5.16 |
| Existing dependency versions | PASS — no versions changed | Original Git lockfile compared with project/package-lock.json |
| Production build | PASS — same output bundle names before and after the split | [Before](build-before.log), [after](build-after.log) |
| Automated tests before the split | PASS — 507/507, no skipped tests | [Baseline log](tests-before.log) |
| Automated tests after final tool updates | PASS — 507/507, no skipped tests | [Final log](tests-after.log) |
| Existing focused coverage configuration | PASS — 98.66% lines, 89.89% branches, 89.14% functions; 507/507 tests | [Coverage log](tests-after-coverage.log), [module configuration](../coverage.config.json) |
| Runtime references | PASS — 190/190 source files reachable from the frontend and 12 API entry points | [Structure check](structure-check.md) |
| Browser fixture compilation | PASS — all 8 fixtures compile with their relocated imports | [Structure check](structure-check.json) |
| Browser fixture rendering | PASS — all 8 pages rendered, with zero JavaScript page errors | [Browser smoke results](browser-smoke.json) |
| Folder documentation | PASS — 44/44 owned support folders documented; all 495 guide links resolve | [Application folder guides](../project-guide/FILES.md), per-folder FILES.md files |
| Credential files | PASS — existing .env/.env.local contents preserved and ignored by Git; .env.example remains eligible for tracking | Original content hashes and git check-ignore |
| Production boundary | PASS — no tests, fixtures, Markdown guides, screenshots, or archives in project/ | [Structure check](structure-check.md) |

The initial split test attempt exposed a CommonJS resolver issue and coverage memory pressure. The support import hook now handles CommonJS explicitly; ordinary tests use four workers and coverage uses two. The complete suite subsequently passed. The initial attempt is retained as [historical output](tests-after-first-attempt.log).

Coverage is for the existing 26-module configuration, not the entire repository. Browser checks verified fixture loading and rendering; they did not exercise live service credentials, payment capture, or a deployed database. This JavaScript repository has no configured TypeScript or lint command.

Changes are local and uncommitted. The hosted Vercel configuration, deployed application, and live database were not modified. Choose Vercel Root Directory according to the connected repository layout: project for this development repository, or the default dot for a client repository containing only the application contents at its root. See [deployment instructions](../DEPLOYMENT.md).
