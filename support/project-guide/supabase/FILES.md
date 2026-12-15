# project/supabase

Database schema and additive migrations required to provision the production application. Filenames are preserved; application errors and tests refer to them.

Application folder: [project/supabase](../../../project/supabase). This guide is stored outside the deployment root.

## Files

| File | Purpose |
| --- | --- |
| [account-settings.sql](../../../project/supabase/account-settings.sql) | Database schema or migration for account settings; see the ordered deployment guide. |
| [admin-experience.sql](../../../project/supabase/admin-experience.sql) | Database schema or migration for admin experience; see the ordered deployment guide. |
| [engage.sql](../../../project/supabase/engage.sql) | Database schema or migration for engage; see the ordered deployment guide. |
| [events-commerce.sql](../../../project/supabase/events-commerce.sql) | Database schema or migration for events commerce; see the ordered deployment guide. |
| [home.sql](../../../project/supabase/home.sql) | Database schema or migration for home; see the ordered deployment guide. |
| [hosted-assets.sql](../../../project/supabase/hosted-assets.sql) | Database schema or migration for hosted assets; see the ordered deployment guide. |
| [install.sql](../../../project/supabase/install.sql) | Single atomic installer for a fresh Supabase database, containing all 23 separate scripts and optional first-owner provisioning. |
| [item-quantity.sql](../../../project/supabase/item-quantity.sql) | Database schema or migration for item quantity; see the ordered deployment guide. |
| [knowledge-visibility.sql](../../../project/supabase/knowledge-visibility.sql) | Database schema or migration for knowledge visibility; see the ordered deployment guide. |
| [multitenant.sql](../../../project/supabase/multitenant.sql) | Database schema or migration for multitenant; see the ordered deployment guide. |
| [page.sql](../../../project/supabase/page.sql) | Database schema or migration for page; see the ordered deployment guide. |
| [platform-governance.sql](../../../project/supabase/platform-governance.sql) | Database schema or migration for platform governance; see the ordered deployment guide. |
| [platform-support.sql](../../../project/supabase/platform-support.sql) | Database schema or migration for platform support; see the ordered deployment guide. |
| [portfolio.sql](../../../project/supabase/portfolio.sql) | Database schema or migration for portfolio; see the ordered deployment guide. |
| [profile-questions.sql](../../../project/supabase/profile-questions.sql) | Database schema or migration for profile questions; see the ordered deployment guide. |
| [registration.sql](../../../project/supabase/registration.sql) | Database schema or migration for registration; see the ordered deployment guide. |
| [schema.sql](../../../project/supabase/schema.sql) | Database schema or migration for schema; see the ordered deployment guide. |
| [security-hardening.sql](../../../project/supabase/security-hardening.sql) | Database schema or migration for security hardening; see the ordered deployment guide. |
| [settings.sql](../../../project/supabase/settings.sql) | Database schema or migration for settings; see the ordered deployment guide. |
| [store-currency.sql](../../../project/supabase/store-currency.sql) | Database schema or migration for store currency; see the ordered deployment guide. |
| [studio-assistant.sql](../../../project/supabase/studio-assistant.sql) | Database schema or migration for studio assistant; see the ordered deployment guide. |
| [studio-chat.sql](../../../project/supabase/studio-chat.sql) | Database schema or migration for studio chat; see the ordered deployment guide. |
| [tenant-boundaries.sql](../../../project/supabase/tenant-boundaries.sql) | Database schema or migration for tenant boundaries; see the ordered deployment guide. |
| [tenant-trigger-repair.sql](../../../project/supabase/tenant-trigger-repair.sql) | Database schema or migration for tenant trigger repair; see the ordered deployment guide. |

Regenerate folder guides from support/ with `npm run docs:folders`.
