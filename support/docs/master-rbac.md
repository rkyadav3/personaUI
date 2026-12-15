# Master tags and feature access

Superadmin → Master creates tags, lists definitions and edits feature permissions. Customers retains tag assignment and account support.

Individual and Organisation are account profile types chosen during first-time profile setup. They are not assignable tags. University, Hospital, Contributors, Standard, Founders, Special, Hero, God, Fraud, Scammer, Narration Setter, Gov-Departments, Commercial/Enterprises, Community and Manufacturer are independent tags. The existing Private profile tag remains available. Master uses a flat list and opens creation/editing in a popup without parent or built-in labels.

The six permissions cover profile/public page editing, content/files/activity, AI knowledge/visitor Q&A, Store/orders/payments, enquiries and invites/suggestions. Each assigned tag must allow a feature. Untagged accounts follow Standard. Defaults retain existing Studio access; Superadmin can restrict any role. Account settings and platform support remain available. Labels never grant platform ownership. Profile type selection does not grant any feature permissions.

Every signed-in request reloads current role permissions from the database. UI navigation refreshes on window focus. The Studio assistant and combined analytics require all six permissions because they access multiple areas. Shared page writes separately enforce Store and activity permissions; content-only accounts use a limited activity API. Delivery assets require Store access.

For an existing database, run `project/supabase/master-rbac.sql` after `admin-experience.sql`, before releasing the application. It preserves assignments and privacy, and reruns preserve edited permissions. An existing custom tag with a newly reserved built-in name receives a `(custom)` suffix; its key, assigned accounts and access rules remain unchanged. Fresh databases use the regenerated `project/supabase/install.sql`.

Validation: `npm test --prefix support`, `npm run build --prefix project`, `npm run db:bundle:check --prefix support`. Browser fixture: `npm run dev:fixtures --prefix support` then `/tests/browser/governance.html?role=owner&view=/superadmin/master`.
