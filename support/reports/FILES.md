# support/reports

Original-file migration map, before/after verification logs, and current integrity reports. Environment-variable values are not recorded.

This folder is outside the production deployment root.

## Files

| File | Purpose |
| --- | --- |
| [browser-smoke.json](browser-smoke.json) | Saved configuration or inspection data. |
| [build-after.log](build-after.log) | Saved command or browser output. |
| [build-before.log](build-before.log) | Saved command or browser output. |
| [build-client-ready.log](build-client-ready.log) | Saved command or browser output. |
| [migration-manifest.json](migration-manifest.json) | Original-to-current file mapping with before-move content hashes and recorded test-path edits. |
| [structure-check.json](structure-check.json) | Machine-readable current structure and integrity results. |
| [structure-check.md](structure-check.md) | Readable file-preservation results and duplicate snapshot reference paths. |
| [supabase-install-tests.log](supabase-install-tests.log) | Saved command or browser output. |
| [supabase-install-verification.md](supabase-install-verification.md) | Complete fresh SQL execution, rollback, owner provisioning, standalone client layout, and 512-test verification results. |
| [tests-after-coverage.log](tests-after-coverage.log) | Saved command or browser output. |
| [tests-after-first-attempt.log](tests-after-first-attempt.log) | Saved command or browser output. |
| [tests-after.log](tests-after.log) | Saved command or browser output. |
| [tests-before.log](tests-before.log) | Saved command or browser output. |
| [tests-client-ready.log](tests-client-ready.log) | Saved command or browser output. |
| [verification.md](verification.md) | Latest build, test, coverage, browser, and deployment-boundary validation results. |

Regenerate folder guides from support/ with `npm run docs:folders`.
