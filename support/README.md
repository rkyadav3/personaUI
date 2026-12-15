# Persona repository guide

The repository has two working folders:

| Folder | Contents |
| --- | --- |
| [project/](../project/) | The standalone React application, Vercel APIs, server services, shared modules, build configuration, and required Supabase SQL. |
| [support/](./) | Tests, development tools, documentation, folder guides, screenshots, logs, archived source, and redundant snapshots. |

Git metadata stays at the development repository root. The application also has its own `.gitignore` so it can be delivered as a standalone client repository. The neighboring `persona-portfolio` folder was outside the scope of this reorganization.

## Install and run

Use Node.js 24 LTS and npm. From the repository root:

```powershell
npm ci --prefix project --include=dev
npm ci --prefix support --include=dev
```

The first command is sufficient for the application. The second installs the test-only PostgreSQL and vector-extension packages.

Local environment files are in `project/`. For a new checkout, copy `project/.env.example` to `project/.env.local` and configure its values privately. Existing local `.env` and `.env.local` files were moved with their contents intact.

| Task | Command from repository root |
| --- | --- |
| Run the app and serverless APIs | `npm run dev --prefix project` |
| Run the frontend with the existing API proxy | `npm run dev:web --prefix project` |
| Build the production frontend | `npm run build --prefix project` |
| Preview the built frontend | `npm run preview --prefix project` |
| Run all automated tests | `npm test --prefix support` |
| Run focused application coverage | `npm run test:coverage --prefix support` |
| Serve mocked browser fixtures | `npm run dev:fixtures --prefix support` |
| Regenerate the single Supabase installer | `npm run db:bundle --prefix support` |
| Verify the combined installer is current | `npm run db:bundle:check --prefix support` |
| Test fresh database installation and rollback | `npm run test:database --prefix support` |
| Check file preservation and production boundaries | `npm run check:structure --prefix support` |
| Regenerate the folder documentation | `npm run docs:folders --prefix support` |

`npm run dev` uses the Vercel CLI, installed globally with `npm install -g vercel`; first-time CLI login and project linkage are interactive. The frontend-only command proxies `/api` to an existing Vercel development server on port 3000. Frontend preview does not run the serverless APIs.

## Production deployment

For a client repository containing the **contents** of `project/` at its root, leave **Vercel Root Directory at the default `.`**. If the connected repository keeps the `project/` folder, set Root Directory to `project`. The included Vite/Vercel configuration installs locked dependencies and builds/deploys the app automatically, using Node.js 24.

Run [supabase/install.sql](../project/supabase/install.sql) once in a fresh Supabase project's SQL Editor, and configure the environment variables in Vercel. The combined file includes all 23 separate scripts and optional first-owner provisioning; the original scripts are retained for later upgrades. The client repository does not need support files or development/test dependencies.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the client repository layout, database installation, environment configuration, and deployment validation. These local changes do not apply migrations to a live database or change the hosted Vercel project settings.

## Folder documentation and retained files

Every owned supporting folder has a `FILES.md` guide. The application's guides mirror its folder tree under [project-guide/](project-guide/FILES.md), keeping Markdown outside the deployment root. Installed third-party packages and generated build folders are excluded from per-folder documentation.

The original feature guides are in [docs/](docs/FILES.md). Historical test evidence is in [docs/testing/](docs/testing/FILES.md). Screenshots and previous browser/design outputs are in [artifacts/](artifacts/FILES.md).

[archive/unused-source/](archive/unused-source/FILES.md) retains the unreferenced `src/components/Offers.jsx` component unchanged. [duplicates/playwright/](duplicates/playwright/FILES.md) retains the two redundant browser snapshots; their identical reference copy remains in the browser artifact folder. No original owned file was deleted.

[reports/migration-manifest.json](reports/migration-manifest.json) maps every original file to its new location. [reports/structure-check.md](reports/structure-check.md) checks original content hashes and source references. [reports/verification.md](reports/verification.md) records the latest verification results.

## Test and browser tooling

Tests import application files from `project/`. The support runner retains `project/` as their working directory, so existing source and SQL reads still work. Its Node import hook resolves application packages from `project/node_modules` and the test-only PGlite package from `support/node_modules`, keeping one React instance for UI tests.

Mocked browser fixtures run separately at `http://127.0.0.1:5179/tests/browser/<name>.html`. Their entry pages are listed in [tests/browser/FILES.md](tests/browser/FILES.md). They are outside the application build and use local fixture data; changes made in these previews do not read or write the deployed Vercel site's settings. Hosting/team/connection settings belong in the Vercel dashboard. Stop that development server with Ctrl+C when finished.
