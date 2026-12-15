import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { repositoryRoot, projectRoot, supportRoot } from './paths.mjs';

const generated = new Set(['node_modules', 'dist', '.vercel', '.git']);
const guideName = 'FILES.md';
const posix = value => value.replaceAll('\\', '/');
const rel = file => posix(path.relative(repositoryRoot, file));
const words = value => value.replace(/\.(?:test|fixture|check)\.(?:js|cjs|jsx)$/, '').replace(/\.[^.]+$/, '')
  .replace(/([a-z\d])([A-Z])/g, '$1 $2').replaceAll(/[-_]/g, ' ');
const link = (from, target, label) => `[${label}](${posix(path.relative(from, target)).split('/').map(encodeURIComponent).join('/')})`;

const folderPurposes = {
  project: 'Standalone Vite application and Vercel API deployment root. Use Vercel Root Directory project in this development repository, or the default dot when only this folder\'s contents are placed at a client repository root.',
  'project/api': 'Vercel HTTP entry points. Keep this directory directly under the deployment root so Vercel discovers every endpoint.',
  'project/server': 'Server-only application services, repositories, provider integrations, and authorization used by the API handlers.',
  'project/shared': 'Domain models, settings, validation, and normalization shared between frontend and backend.',
  'project/src': 'React application entry points and application-wide styling.',
  'project/src/components': 'Reusable React components for navigation, dialogs, account controls, and application layout.',
  'project/src/components/commerce': 'Product editing, shop displays, checkout, currency settings, and commerce dialogs.',
  'project/src/components/home': 'Public directory product dialogs and offering ratings.',
  'project/src/components/portfolio': 'Published portfolio pages, public chat, events, contact forms, and editor controls.',
  'project/src/components/profile': 'Profile editing, published visibility, contributions, and offerings.',
  'project/src/lib': 'Frontend API access, authentication, hooks, state helpers, formatting, and display models.',
  'project/src/pages': 'Route-level React screens for public visitors, members, and platform administrators.',
  'project/src/styles': 'Feature stylesheets imported by the React components and pages.',
  'project/public': 'Optional public static assets copied by Vite. This directory was empty when the project was organized.',
  'project/supabase': 'Database schema and additive migrations required to provision the production application. Filenames are preserved; application errors and tests refer to them.',
  support: 'Development and reference material, maintained outside the Vercel deployment root. Start with README.md and DEPLOYMENT.md.',
  'support/docs': 'Current feature and setup documentation moved from the original docs directory. Application paths in these documents are relative to project/.',
  'support/docs/testing': 'Historical test plans and verification evidence. The current test command and latest results are documented in support/README.md and support/reports/verification.md.',
  'support/tests': 'Preserved automated tests. Relative imports point to project/; the test runner uses project/ as its working directory for existing source and SQL reads.',
  'support/tests/browser': 'Mocked browser fixtures and Playwright scenarios, served with npm run dev:fixtures from support/. All fixture checks use port 5179.',
  'support/tests/support': 'Offline test helpers, separate from the production server repositories.',
  'support/tools': 'Local test, browser-fixture, folder-guide, and integrity-check tools. These scripts are not part of the production application.',
  'support/reports': 'Original-file migration map, before/after verification logs, and current integrity reports. Environment-variable values are not recorded.',
  'support/artifacts': 'Screenshots, design demos, reference documents, browser snapshots, and historical logs retained for reference.',
  'support/artifacts/playwright': 'Original .playwright-mcp output. Redundant copies of identical snapshots are separated under support/duplicates/playwright.',
  'support/artifacts/browser-checks': 'Screenshots previously stored beside browser test fixtures.',
  'support/artifacts/design': 'Design captures previously stored at the repository root.',
  'support/artifacts/impeccable': 'Original .impeccable design-review material. Archived helper scripts may refer to the original layout and are retained as historical evidence.',
  'support/artifacts/qa': 'Original docs/qa captures and reports, grouped by their existing capture date.',
  'support/archive': 'Source retained for reference after verifying it is outside the application dependency graph.',
  'support/archive/unused-source': 'Original source paths are mirrored here to record where an unused file came from.',
  'support/duplicates': 'Redundant files preserved separately rather than deleted. See reports/structure-check.md for each retained reference copy.',
  'support/duplicates/playwright': 'Two browser snapshots byte-identical to the retained page-2026-11-12T05-47-44-474Z.yml snapshot in support/artifacts/playwright.',
};

const filePurposes = {
  'project/.env': 'Ignored local environment configuration; values are kept private.',
  'project/.env.local': 'Ignored local service credentials and environment overrides.',
  'project/.env.example': 'Tracked variable-name template used to configure local and hosted environments.',
  'project/.gitignore': 'Keeps local credentials, dependencies, and generated builds out of a standalone client repository.',
  'project/.vercelignore': 'Excludes local credentials, installed dependencies, and generated builds from CLI deployment uploads.',
  'project/package.json': 'Pinned Node.js 24 runtime, application/build dependencies, and dev/build/preview commands. Test dependencies live in support/.',
  'project/package-lock.json': 'Locked application dependency versions used by npm ci.',
  'project/vite.config.js': 'React compilation and local API proxy settings.',
  'project/vercel.json': 'Reproducible installation/build commands, function durations, SPA routing, and HTTP headers.',
  'project/index.html': 'Browser HTML entry point loading src/main.jsx.',
  'project/supabase/install.sql': 'Single atomic installer for a fresh Supabase database, containing all 23 separate scripts and optional first-owner provisioning.',
  'project/src/main.jsx': 'Bootstraps the React app and imports global styles.',
  'project/src/App.jsx': 'Client routes and lazy-loaded page components.',
  'project/src/styles.css': 'Application-wide styles and imported design/feature stylesheets.',
  'support/package.json': 'Commands and test-only dependencies for the supporting workspace.',
  'support/package-lock.json': 'Locked versions of test-only dependencies.',
  'support/coverage.config.json': 'Preserved list of application modules included by the focused coverage command.',
  'support/README.md': 'Repository layout, clean installation, run commands, and maintenance instructions.',
  'support/DEPLOYMENT.md': 'Vercel deployment root, environment configuration, database migration order, and production checks.',
  'support/tests/support/database.js': 'Scripted database responses for offline repository tests.',
  'support/tools/paths.mjs': 'Portable project/support paths and application package resolution.',
  'support/tools/resolve-project.mjs': 'Support-process import hook that shares application packages while resolving the test database from support/.',
  'support/tools/run-tests.mjs': 'Runs the preserved Node test suite from project/ with optional focused coverage.',
  'support/tools/serve-fixtures.mjs': 'Starts an isolated local Vite server for mocked browser fixtures.',
  'support/tools/check-structure.mjs': 'Checks retained-file hashes, production boundaries, source reachability, and browser-fixture compilation.',
  'support/tools/generate-supabase-install.mjs': 'Combines every source SQL script in dependency order into the self-contained fresh database installer; --check detects stale output.',
  'support/tools/update-guides.mjs': 'Regenerates per-folder FILES.md guides without placing Markdown in project/.',
  'support/reports/migration-manifest.json': 'Original-to-current file mapping with before-move content hashes and recorded test-path edits.',
  'support/reports/structure-check.json': 'Machine-readable current structure and integrity results.',
  'support/reports/structure-check.md': 'Readable file-preservation results and duplicate snapshot reference paths.',
  'support/reports/verification.md': 'Latest build, test, coverage, browser, and deployment-boundary validation results.',
  'support/reports/supabase-install-verification.md': 'Complete fresh SQL execution, rollback, owner provisioning, standalone client layout, and 512-test verification results.',
  'support/archive/unused-source/src/components/Offers.jsx': 'Unreferenced legacy offerings panel, preserved unchanged. Its original ./Glass.jsx import refers to the original src/components location.',
};

const apiPurposes = {
  admin: 'Authenticated admin operations, content, settings, knowledge sync, and Studio commands.',
  chat: 'Public persona chat answers backed by published knowledge and model retrieval.',
  enquiry: 'Public contact-form submissions.', home: 'Public profile and product directory reads.',
  media: 'Access-controlled hosted media delivery.', 'my-purchases': 'Verified buyer purchase recovery.',
  payments: 'Checkout, free claims, and purchase/payment operations.', profile: 'Published profile and portfolio reads.',
  'razorpay-webhook': 'Razorpay payment-event signature verification and processing.',
  rsvp: 'Public event attendance responses.', site: 'Published site settings and offerings.', track: 'Public engagement recording.',
};
const serverPurposes = {
  account: 'Personal account settings and credential changes.', adminActivity: 'Admin activity records and validation.',
  assets: 'Owner-bound hosted asset records and access rules.', assetStorage: 'Supabase Storage operations for hosted assets.',
  auth: 'Registration, password checks, login finalization, and signed sessions.', buyerAccess: 'Verified buyer identities and private delivery access.',
  catalogue: 'Shared catalogue item validation and persistence.', chatHistory: 'Public persona conversation logging.',
  chunker: 'Knowledge text chunking.', commerce: 'Commerce models and purchase response normalization.',
  config: 'Server environment and feature configuration.', embed: 'Embedding model integration.',
  engage: 'Updates, schedules, events, and enquiries.', events: 'Event validation and public event shapes.',
  extract: 'Text extraction from uploaded documents.', gemini: 'Gemini model requests and response handling.',
  governance: 'Platform roles, customer settings, and moderation.', home: 'Public directory data composition.',
  http: 'HTTP parsing, errors, and request helpers.', indexer: 'Knowledge synchronization and embedding indexing.',
  invites: 'Invitation creation, lookup, and ownership.', knowledgeBoundary: 'Published knowledge and tenant visibility boundaries.',
  paymentCrypto: 'Encryption and decryption of private payment snapshots.', paymentService: 'Checkout and verified payment lifecycle.',
  platform: 'Platform administrator operations.', platformSupport: 'Support case lifecycle and owner/member access.',
  profile: 'Profile extraction, normalization, contributions, offerings, and publication.', publicRepository: 'Owner-scoped public data repository.',
  razorpay: 'Razorpay API and signature helpers.', rsvpService: 'Attendance response validation and persistence.',
  search: 'Vector and keyword knowledge retrieval.', site: 'Site/portfolio settings and publication.',
  store: 'Files, folders, topics, templates, and writing repositories.', studioAssistant: 'Administrative AI conversation and command review flow.',
  studioChatHistory: 'Private saved Studio conversations.', studioOperations: 'Authorized execution of reviewed Studio commands.',
  studioPlan: 'Studio command-plan validation.', studioReviews: 'Saved review proposals and one-time approval checks.',
  supabase: 'Server-side Supabase client.', tags: 'Tag validation and normalization.',
  tenant: 'Tenant lookup and access scoping.', track: 'Profile and offering engagement metrics.',
};

function purpose(file) {
  const key = rel(file);
  if (filePurposes[key]) return filePurposes[key];
  const base = path.basename(file);
  const stem = base.replace(/\.[^.]+$/, '');
  if (key.startsWith('project/api/')) return apiPurposes[stem] || 'HTTP API handler.';
  if (key.startsWith('project/server/')) return serverPurposes[stem] || `${words(base)} server service.`;
  if (key.startsWith('project/shared/')) return `${words(base)} domain values, validation, or normalization shared by client and server.`;
  if (key.startsWith('project/supabase/')) return `Database schema or migration for ${words(base)}; see the ordered deployment guide.`;
  if (key.startsWith('project/src/pages/')) return `${words(base)} route-level React screen.`;
  if (key.startsWith('project/src/components/')) return `${words(base)} React UI component.`;
  if (key.startsWith('project/src/lib/')) return `${words(base)} frontend helper or hook.`;
  if (key.startsWith('project/src/styles/')) return `${words(base)} feature styles.`;
  if (/\.test\.(?:js|cjs)$/.test(base)) return `Automated tests for ${words(base)}.`;
  if (/\.fixture\.jsx$/.test(base)) return `Local mocked browser fixture for ${words(base)}.`;
  if (/\.check\.cjs$/.test(base)) return `Playwright scenario for ${words(base)}.`;
  if (key.startsWith('support/tests/browser/') && base.endsWith('.html')) return 'HTML entry point for its matching local browser fixture.';
  if (key.startsWith('support/tests/browser/') && base.endsWith('.css')) return 'Styles used only by its browser fixture.';
  if (/\.png$/i.test(base)) return 'Saved UI screenshot or design mockup.';
  if (/\.log$/i.test(base)) return 'Saved command or browser output.';
  if (/\.yml$/i.test(base)) return 'Saved browser accessibility/page snapshot.';
  if (/\.pdf$/i.test(base)) return 'Retained reference PDF.';
  if (/\.md$/i.test(base)) return 'Setup, feature, or verification documentation.';
  if (/\.json$/i.test(base)) return 'Saved configuration or inspection data.';
  if (/^bundle\.(?:js|css)$/.test(base)) return 'Generated design-review demo bundle.';
  if (key.startsWith('support/artifacts/') && base.endsWith('.cjs')) return 'Archived design-review helper; paths may refer to the original layout.';
  return 'Supporting reference file.';
}

function directoriesIn(root) {
  return [root, ...readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !generated.has(entry.name))
    .flatMap(entry => directoriesIn(path.join(root, entry.name)))];
}
let guideCount = 0;
function writeGuide(directory, destination, production) {
  const key = rel(directory);
  mkdirSync(destination, { recursive: true });
  const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const files = entries.filter(entry => entry.isFile() && entry.name !== guideName);
  const children = entries.filter(entry => entry.isDirectory() && !generated.has(entry.name));
  const childGuide = child => production
    ? path.join(supportRoot, 'project-guide', path.relative(projectRoot, path.join(directory, child.name)), guideName)
    : path.join(directory, child.name, guideName);
  const lines = [
    `# ${key}`, '',
    folderPurposes[key] || (key.startsWith('support/archive/') ? 'Preserved historical source, kept outside the runnable project.' : 'Supporting files grouped under this folder.'), '',
    production ? `Application folder: ${link(destination, directory, key)}. This guide is stored outside the deployment root.` : 'This folder is outside the production deployment root.', '',
    '## Files', '',
    ...(files.length ? ['| File | Purpose |', '| --- | --- |', ...files.map(entry => `| ${link(destination, path.join(directory, entry.name), entry.name)} | ${purpose(path.join(directory, entry.name))} |`)] : ['There are no owned files directly in this folder.']), '',
    ...(children.length ? ['## Subfolders', '', ...children.map(child => `- ${link(destination, childGuide(child), child.name)}`), ''] : []),
  ];
  if (directory === projectRoot) lines.push('## Generated local folders', '',
    '- node_modules/: installed application and build dependencies; regenerate with npm ci --include=dev.',
    '- dist/: generated frontend build; regenerate with npm run build.',
    '- .vercel/: local Vercel project linkage, created by the CLI when needed.',
    'These folders are ignored by Git and are not included in the owned-file inventory.', '');
  lines.push('Regenerate folder guides from support/ with `npm run docs:folders`.', '');
  writeFileSync(path.join(destination, guideName), lines.join('\n'));
  guideCount++;
}

for (const directory of directoriesIn(projectRoot)) {
  writeGuide(directory, path.join(supportRoot, 'project-guide', path.relative(projectRoot, directory)), true);
}
for (const directory of directoriesIn(supportRoot)) {
  if (directory === path.join(supportRoot, 'project-guide') || directory.startsWith(path.join(supportRoot, 'project-guide') + path.sep)) continue;
  writeGuide(directory, directory, false);
}
console.log(`Updated ${guideCount} folder guides under support/. No Markdown was added to project/.`);
