# support

Development and reference material, maintained outside the Vercel deployment root. Start with README.md and DEPLOYMENT.md.

This folder is outside the production deployment root.

## Files

| File | Purpose |
| --- | --- |
| [coverage.config.json](coverage.config.json) | Preserved list of application modules included by the focused coverage command. |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Vercel deployment root, environment configuration, database migration order, and production checks. |
| [package-lock.json](package-lock.json) | Locked versions of test-only dependencies. |
| [package.json](package.json) | Commands and test-only dependencies for the supporting workspace. |
| [README.md](README.md) | Repository layout, clean installation, run commands, and maintenance instructions. |

## Subfolders

- [archive](archive/FILES.md)
- [artifacts](artifacts/FILES.md)
- [docs](docs/FILES.md)
- [duplicates](duplicates/FILES.md)
- [project-guide](project-guide/FILES.md)
- [reports](reports/FILES.md)
- [tests](tests/FILES.md)
- [tools](tools/FILES.md)

Regenerate folder guides from support/ with `npm run docs:folders`.
