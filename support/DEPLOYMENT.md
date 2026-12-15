# Production deployment

For the client repository, copy the contents of `project/` to the repository root. `package.json`, `package-lock.json`, `vercel.json`, `index.html`, `src/`, `api/`, `server/`, `shared/`, and `supabase/` should be directly at that root. Include the application's `.gitignore` and `.env.example`.

| Connected Git repository layout | Vercel Root Directory |
| --- | --- |
| Only the application contents at the repository root | Leave the default `.` |
| Application files inside a `project/` folder | Set `project` |

The client does not need `support/`. Keep local `.env` files, `node_modules/`, `dist/`, and `.vercel/` out of the client repository; the standalone `.gitignore` excludes them. After importing the Git repository, Vercel uses the included configuration to install locked dependencies, build the frontend, and deploy the serverless APIs. It does not run the database installer or supply service credentials automatically.

The local `tests/browser/settings-refinement.html` page is an isolated app UI preview using sample data. It does not read settings saved on your deployed site or configure Vercel's team access, website connections, or deployment root. Manage hosting settings in the Vercel dashboard.

The application configuration is in [project/vercel.json](../project/vercel.json): framework Vite, installation `npm ci --include=dev`, build `npm run build`, output `dist`, and API entry points under `api/`. Node.js 24 is pinned in the application manifest. Build dependencies are required during installation; database-test dependencies are declared only in `support/package.json`.

## Reproduce the build

From the repository root:

```powershell
npm ci --prefix project --include=dev
npm run build --prefix project
```

The generated `project/dist/` folder is the frontend output. A complete deployment also needs Vercel to deploy the API handlers and their server/shared dependencies; copying only `dist/` does not run the backend.

Tests, Markdown guides, screenshots, logs, and archived files are outside the application root. Local dependencies, generated builds, `.vercel/`, and private `.env*` files are ignored by Git. [project/.vercelignore](../project/.vercelignore) also excludes them from CLI deployment uploads.

## Environment configuration

Use [project/.env.example](../project/.env.example) as the variable-name template. Existing local `.env` and `.env.local` values were preserved in `project/`. Add hosted values privately in Vercel, choosing the intended Preview or Production environment, then rebuild/redeploy.

See [Vercel environment setup](docs/vercel-environment-setup.md) for Supabase, Gemini, sessions, Razorpay, webhook, and payment encryption settings. Keep existing production `SESSION_SECRET` and `PAYMENT_ENCRYPTION_KEY` values stable. Only the intended public Supabase variables use the `VITE_` prefix; those values are embedded at build time.

Configure `SUPERADMIN_EMAILS` and provision the first owner using the trusted account setup described in [platform governance](docs/platform-governance.md). Public registration does not provision platform owners.

## Database files and order

For a new Supabase project, use [supabase/install.sql](../project/supabase/install.sql). Open **Supabase → SQL Editor → New query**, paste the entire file, and click **Run** once. It includes every one of the 23 separate scripts in the order below, within one transaction. It creates all 32 application tables, functions, indexes, triggers, row-level security, and storage buckets. The original scripts remain available for incremental upgrades.

The installer checks that it is running against Supabase's managed storage schema/API roles and that application tables do not already exist. An error rolls back application schema and bucket changes. Use the separate migrations for an existing installation.

### Optional first platform owner in the same run

The first three `persona.bootstrap_owner_*` values near the top of the SQL file are blank. To provision the first owner during installation, fill in the owner's email, user ID, and a bcrypt password hash with cost 12 **in the private SQL Editor query**. Do not enter a plaintext password in the hash field. Add the same email to `SUPERADMIN_EMAILS` in Vercel.

Leaving all three values blank creates no account; provision the first owner separately before using invite-only registration. Partially filled or invalid values abort the installation. The owner account uses the app's custom authentication, as described in [platform governance](docs/platform-governance.md).

### Separate scripts retained for upgrades

The following order follows the prerequisites in the preserved SQL headers. Paths below are relative to `project/`. For an existing database, compare installed migrations first and apply the missing steps in dependency order. Do not rerun older setup scripts over newer storage hardening; `settings.sql` originally declares a public backgrounds bucket, whereas `hosted-assets.sql` makes it private.

| Order | SQL file | Purpose |
| --- | --- | --- |
| 1 | [supabase/schema.sql](../project/supabase/schema.sql) | Base knowledge tables and vector search. |
| 2 | [supabase/multitenant.sql](../project/supabase/multitenant.sql) | Accounts, invitations, and owner scoping. |
| 3 | [supabase/registration.sql](../project/supabase/registration.sql) | Profiles, contributions, and offerings. |
| 4 | [supabase/settings.sql](../project/supabase/settings.sql) | Per-owner site settings. |
| 5 | [supabase/home.sql](../project/supabase/home.sql) | Directory views, clicks, and ratings. |
| 6 | [supabase/page.sql](../project/supabase/page.sql) | Public-page settings and media fields. |
| 7 | [supabase/portfolio.sql](../project/supabase/portfolio.sql) | Portfolio content. |
| 8 | [supabase/engage.sql](../project/supabase/engage.sql) | Updates, schedules, and enquiries. |
| 9 | [supabase/events-commerce.sql](../project/supabase/events-commerce.sql) | Events, attendance, and purchases. |
| 10 | [supabase/studio-assistant.sql](../project/supabase/studio-assistant.sql) | Saved administrative command reviews. |
| 11 | [supabase/studio-chat.sql](../project/supabase/studio-chat.sql) | Private administrative conversations. |
| 12 | [supabase/profile-questions.sql](../project/supabase/profile-questions.sql) | Visitor questions and saved persona answers. |
| 13 | [supabase/platform-governance.sql](../project/supabase/platform-governance.sql) | Platform administration and financial ledger. |
| 14 | [supabase/platform-support.sql](../project/supabase/platform-support.sql) | Private support tickets and messages. |
| 15 | [supabase/admin-experience.sql](../project/supabase/admin-experience.sql) | Tag registry, activity snapshots, and insights. |
| 16 | [supabase/knowledge-visibility.sql](../project/supabase/knowledge-visibility.sql) | Current source visibility in knowledge retrieval. |
| 17 | [supabase/security-hardening.sql](../project/supabase/security-hardening.sql) | Atomic login finalization and protected rating aggregation. |
| 18 | [supabase/account-settings.sql](../project/supabase/account-settings.sql) | Account changes and session versioning. |
| 19 | [supabase/hosted-assets.sql](../project/supabase/hosted-assets.sql) | Hosted asset registry and private storage boundaries. |
| 20 | [supabase/tenant-boundaries.sql](../project/supabase/tenant-boundaries.sql) | Database-enforced owner/relationship checks. |
| 21 | [supabase/tenant-trigger-repair.sql](../project/supabase/tenant-trigger-repair.sql) | Repair for no-argument tenant-reference triggers. |
| 22 | [supabase/item-quantity.sql](../project/supabase/item-quantity.sql) | Atomic inventory reservations. |
| 23 | [supabase/store-currency.sql](../project/supabase/store-currency.sql) | Owner-scoped currency updates. |

Apply the combined installer to a fresh project, or the required separate migrations to an existing installation, before deploying the matching code. Login fails closed without the login-finalization migration. All 23 source scripts remain unchanged. The complete installer has been executed locally using PostgreSQL with real pgvector/pgcrypto extensions and mocked Supabase-managed scaffolding; it has not been applied to a live Supabase project.

Regenerate the combined SQL after changing source migrations with `npm run db:bundle --prefix support`. Verify it is current with `npm run db:bundle:check --prefix support`. These development tools are not required in the client repository: the generated SQL file is self-contained.

## Verify before release

From the repository root:

```powershell
npm ci --prefix support --include=dev
npm run check:structure --prefix support
npm run test:coverage --prefix support
```

Current local results are recorded in [reports/verification.md](reports/verification.md). After applying the intended database/environment configuration and deploying to Preview, verify public directory/profile rendering, sign-in, administrative saves, private uploads/downloads, and the payment flow with test credentials before releasing to Production. Razorpay webhook and Supabase OTP/provider setup are described in the existing feature guides.
