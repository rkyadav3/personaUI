# project

Standalone Vite application and Vercel API deployment root. Use Vercel Root Directory project in this development repository, or the default dot when only this folder's contents are placed at a client repository root.

Application folder: [project](../../project). This guide is stored outside the deployment root.

## Files

| File | Purpose |
| --- | --- |
| [.env](../../project/.env) | Ignored local environment configuration; values are kept private. |
| [.env.example](../../project/.env.example) | Tracked variable-name template used to configure local and hosted environments. |
| [.env.local](../../project/.env.local) | Ignored local service credentials and environment overrides. |
| [.gitignore](../../project/.gitignore) | Keeps local credentials, dependencies, and generated builds out of a standalone client repository. |
| [.vercelignore](../../project/.vercelignore) | Excludes local credentials, installed dependencies, and generated builds from CLI deployment uploads. |
| [index.html](../../project/index.html) | Browser HTML entry point loading src/main.jsx. |
| [package-lock.json](../../project/package-lock.json) | Locked application dependency versions used by npm ci. |
| [package.json](../../project/package.json) | Pinned Node.js 24 runtime, application/build dependencies, and dev/build/preview commands. Test dependencies live in support/. |
| [vercel.json](../../project/vercel.json) | Reproducible installation/build commands, function durations, SPA routing, and HTTP headers. |
| [vite.config.js](../../project/vite.config.js) | React compilation and local API proxy settings. |

## Subfolders

- [api](api/FILES.md)
- [public](public/FILES.md)
- [server](server/FILES.md)
- [shared](shared/FILES.md)
- [src](src/FILES.md)
- [supabase](supabase/FILES.md)

## Generated local folders

- node_modules/: installed application and build dependencies; regenerate with npm ci --include=dev.
- dist/: generated frontend build; regenerate with npm run build.
- .vercel/: local Vercel project linkage, created by the CLI when needed.
These folders are ignored by Git and are not included in the owned-file inventory.

Regenerate folder guides from support/ with `npm run docs:folders`.
