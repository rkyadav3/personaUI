// Every lazily loaded page, keyed by name, so routes and link prefetching share one import per page.
// Calling a loader more than once is free: the browser and Vite reuse the same module request.
export const pageLoaders = {
  Layout: () => import('../components/Layout.jsx'),
  Overview: () => import('../pages/Overview.jsx'),
  FileManager: () => import('../pages/FileManager.jsx'),
  AddFiles: () => import('../pages/AddFiles.jsx'),
  Topics: () => import('../pages/Topics.jsx'),
  Writing: () => import('../pages/Writing.jsx'),
  Templates: () => import('../pages/Templates.jsx'),
  KnowledgeIndex: () => import('../pages/KnowledgeIndex.jsx'),
  Profile: () => import('../pages/Profile.jsx'),
  Settings: () => import('../pages/Settings.jsx'),
  Integrations: () => import('../pages/Integrations.jsx'),
  WorkspaceOperations: () => import('../pages/WorkspaceOperations.jsx'),
  Team: () => import('../pages/Team.jsx'),
  Webhooks: () => import('../pages/Webhooks.jsx'),
  WorkspaceExport: () => import('../pages/WorkspaceExport.jsx'),
  PublicProfile: () => import('../pages/PublicProfile.jsx'),
  SuperAdmin: () => import('../pages/SuperAdmin.jsx'),
  Jobs: () => import('../pages/Jobs.jsx'),
  JobsProfileHome: () => import('../pages/JobsProfileHome.jsx'),
  JobsProfileReviews: () => import('../pages/JobsProfileReviews.jsx'),
  Master: () => import('../pages/Master.jsx'),
  Invites: () => import('../pages/Invites.jsx'),
  Suggestions: () => import('../pages/Suggestions.jsx'),
  Support: () => import('../pages/Support.jsx'),
  PlatformPayments: () => import('../pages/PlatformPayments.jsx'),
  MainSiteSettings: () => import('../pages/MainSiteSettings.jsx'),
  Register: () => import('../pages/Register.jsx'),
  ContentManager: () => import('../pages/ContentManager.jsx'),
  Store: () => import('../pages/Store.jsx'),
  LegacyContentRedirect: () => import('../pages/LegacyContentRedirect.jsx'),
  Enquiries: () => import('../pages/Enquiries.jsx'),
  Purchases: () => import('../pages/Purchases.jsx'),
  MyPurchases: () => import('../pages/MyPurchases.jsx'),
  Questions: () => import('../pages/Questions.jsx'),
};

// Admin paths (the first segment after /admin or /superadmin) mapped to the page that renders them.
const ADMIN_PAGES = { '': 'Overview', home: 'JobsProfileHome', jobs: 'Jobs', profile: 'Profile', settings: 'Settings', integrations: 'Integrations', team: 'Team', webhooks: 'Webhooks', export: 'WorkspaceExport', files: 'FileManager', add: 'AddFiles', topics: 'Topics', writing: 'Writing', templates: 'Templates', knowledge: 'KnowledgeIndex', store: 'Store', activity: 'ContentManager', enquiries: 'Enquiries', questions: 'Questions', purchases: 'Purchases', invites: 'Invites', suggestions: 'Suggestions', support: 'Support' };
const PLATFORM_PAGES = { '': 'SuperAdmin', customers: 'SuperAdmin', profiles: 'SuperAdmin', master: 'Master', 'job-profiles': 'JobsProfileReviews', workspaces: 'WorkspaceOperations', invites: 'Invites', suggestions: 'Suggestions', support: 'Support', sales: 'PlatformPayments', settings: 'MainSiteSettings' };

const started = new Set();
/** Start downloading the page for a Studio path (with or without ?query) so it is ready before it is opened. */
export function preloadRoute(to) {
  const path = String(to || '').split(/[?#]/)[0].replace(/\/+$/, '');
  const [, root, segment = ''] = path.split('/');
  const name = root === 'admin' ? ADMIN_PAGES[segment] : root === 'superadmin' ? PLATFORM_PAGES[segment] : null;
  if (root === 'admin' || root === 'superadmin') load('Layout');
  if (name) load(name);
}
function load(name) {
  if (started.has(name) || !pageLoaders[name]) return;
  started.add(name);
  pageLoaders[name]().catch(() => started.delete(name));
}
/** Prefetch a list of paths when the browser is idle, a few at a time, without competing with the first screen. */
export function preloadWhenIdle(paths) {
  const queue = [...paths];
  const idle = globalThis.requestIdleCallback || (fn => setTimeout(fn, 1200));
  const next = () => { const path = queue.shift(); if (!path) return; preloadRoute(path); idle(next); };
  idle(next);
}
