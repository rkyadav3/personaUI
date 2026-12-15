# Fresh installation and client deployment verification

Verified locally on 19 November 2026 with Node.js 24.17.0 and npm 11.18.0.

The client can publish only the contents of `project/` at its Git repository root. The standalone application `.gitignore` excludes local credentials and generated dependencies/builds. With this layout, Vercel Root Directory is the default dot. If the repository retains the `project/` wrapper, use project as Root Directory.

The application manifest and lockfile pin Node.js 24, which is [supported by Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). Existing application dependency versions were retained; the added pgvector test package is declared only in support/.

| Check | Result | Evidence |
| --- | --- | --- |
| Original individual SQL scripts | PASS — all 23 retain their original hashes | Original-file migration manifest |
| Combined SQL completeness | PASS — matches all 23 ordered source scripts | npm run db:bundle:check |
| Fresh schema installation | PASS — all 32 application tables, RLS, vector/crypto extensions, and HNSW index created | [Database tests](supabase-install-tests.log) |
| Tenant trigger and storage protection | PASS — uploads work; anonymous access remains blocked even with a pre-existing broad storage read policy | Database tests |
| Atomicity | PASS — an injected failure near the end rolls back schema and bucket changes | Database tests |
| Existing installation protection | PASS — rerun refuses existing app tables and preserves data | Database tests |
| Optional first-owner provisioning | PASS — creates only the configured owner; incomplete configuration rolls back installation | Database tests |
| Application build | PASS | [Build log](build-client-ready.log) |
| Complete automated test suite | PASS — 512/512, no skipped tests | [Test log](tests-client-ready.log) |
| Standalone Git exclusions | PASS — project/.gitignore matches .env, .env.local, node_modules, and dist | git check-ignore --no-index -v |

The database tests execute the complete SQL file unchanged using PostgreSQL through PGlite with real pgvector and pgcrypto extensions. Only Supabase-managed storage tables, API roles, and default privileges are recreated as local scaffolding. The tests do not modify or verify a live Supabase project or Vercel deployment.

The checked-in installer has blank owner configuration values and contains no owner password/hash. Optional owner values should be filled privately in the Supabase SQL Editor; the owner email must match SUPERADMIN_EMAILS in Vercel. Application environment variables and optional payment/OTP providers remain hosting/provider configuration.
