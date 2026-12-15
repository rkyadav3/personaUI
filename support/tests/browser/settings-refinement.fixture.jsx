import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import App from '../../../project/src/App.jsx';
import Icon from '../../../project/src/components/portfolio/Icon.jsx';
import { normalizePage } from '../../../project/shared/pageSettings.js';
import { normalizePortfolio } from '../../../project/shared/portfolio.js';
import { normalizeBg } from '../../../project/shared/siteSettings.js';
import { VISIBILITY_DEFAULTS } from '../../../project/shared/profileSchema.js';
import '../../../project/src/styles.css';
import './settings-refinement.css';

// Narrow prototype: original deployed-page components, local sample responses,
// and presentation refinements only. No production components are edited.
let user = { id: 'settings-demo', name: 'Demo user', email: 'demo@example.test', slug: 'demo-user', isAdmin: true };
const state = {
  site: { page: normalizePage({ glass: { on: false } }), portfolio: normalizePortfolio({ bio: 'A short introduction to your work.' }), bg: normalizeBg(), heroUrl: null, imageUrl: null },
  profile: { name: user.name, purpose: 'Your profile introduction.', status: 'published', visibility: structuredClone(VISIBILITY_DEFAULTS), education: [], contact: {}, expertise: [] },
  paymentEnabled: true,
};
window.fetch = async (url, options) => {
  if (url === '/api/track') return Response.json({ ok: true });
  if (url !== '/api/admin') return Response.json({ error: 'This preview does not connect to external services.' }, { status: 400 });
  const { op, args = {} } = JSON.parse(options.body);
  switch (op) {
    case 'auth.me': return Response.json({ user });
    case 'site.get': return Response.json(state.site);
    case 'profile.get': return Response.json({ profile: state.profile, contributions: [] });
    case 'enquiries.count': return Response.json({ new: 0 });
    case 'page.preview': return Response.json({ ...state.profile, page: state.site.page, portfolio: state.site.portfolio, contributions: [] });
    case 'page.save':
      if (args.page) state.site.page = normalizePage(args.page);
      if (args.portfolioPatch) state.site.portfolio = normalizePortfolio({ ...state.site.portfolio, ...args.portfolioPatch });
      if (args.portfolio) state.site.portfolio = normalizePortfolio(args.portfolio);
      if (args.bg) state.site.bg = normalizeBg(args.bg);
      return Response.json(state.site);
    case 'profile.visibility': state.profile.visibility = args.visibility; return Response.json({ ok: true });
    case 'payments.settings': return Response.json({ configured: true, webhookConfigured: true, testMode: true, enabled: state.paymentEnabled });
    case 'payments.saveSettings': state.paymentEnabled = args.enabled; return Response.json({ ok: true });
    case 'account.change':
      if (args.kind === 'password') return Response.json({ error: 'Password changes are disabled in this UI preview.' }, { status: 400 });
      if (user.userIdNextChangeAt) return Response.json({ error: 'Next user ID change is available in 14 days.' }, { status: 409 });
      user = { ...user, slug: args.userId, userIdNextChangeAt: new Date(Date.now() + 14 * 86400000).toISOString() };
      return Response.json({ user });
    default: return Response.json({ error: 'This action is outside the single Settings-page preview.' }, { status: 400 });
  }
};

const groups = [
  { title: 'Account & profile', description: 'Sign-in, personal details and visibility.', items: [['Account', 'shield', '/admin/settings?tab=account'], ['Profile', 'users', '/admin/profile'], ['Privacy', 'shield', '/admin/settings?tab=privacy']] },
  { title: 'Public pages & checkout', description: 'Page appearance and payment preferences.', items: [['Public page editor', 'template', '/admin/settings'], ['Payments', 'box', '/admin/settings?tab=payments']] },
  { title: 'Help & feedback', description: 'Get help or suggest an improvement.', items: [['Support', 'chat', '/admin/support'], ['Suggestions', 'spark', '/admin/suggestions']] },
];

function SettingsRefinement() {
  const location = useLocation();
  const [header, setHeader] = useState(null);
  const [editor, setEditor] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    document.body.classList.add('settings-refinement');
    const update = () => { setHeader(document.querySelector('.admin-section-header')); setEditor(document.querySelector('.portfolio-areas')); };
    const observer = new MutationObserver(update); observer.observe(document.getElementById('root'), { childList: true, subtree: true }); update();
    const keepInSettings = event => {
      const link = event.target.closest('a[href]');
      if (!link || link.classList.contains('studio-skip')) return;
      const href = link.getAttribute('href');
      if ((href.startsWith('/admin/settings') || href === '#studio-main') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) return;
      event.preventDefault(); event.stopPropagation();
      setMessage('This demo focuses on Settings. Other pages are outside this preview.');
    };
    document.addEventListener('click', keepInSettings, true);
    document.addEventListener('auxclick', keepInSettings, true);
    const containShortcut = event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); event.stopPropagation(); setMessage('This demo focuses on the Settings page.'); } };
    document.addEventListener('keydown', containShortcut, true);
    return () => { observer.disconnect(); document.removeEventListener('click', keepInSettings, true); document.removeEventListener('auxclick', keepInSettings, true); document.removeEventListener('keydown', containShortcut, true); document.body.classList.remove('settings-refinement'); };
  }, []);
  const tab = new URLSearchParams(location.search).get('tab');
  const selected = !tab || !['account', 'privacy', 'payments'].includes(tab) ? 'Public page editor' : tab === 'account' ? 'Account' : tab === 'privacy' ? 'Privacy' : 'Payments';
  return <>
    <div className="settings-demo-note"><span>Settings UI preview</span><small>Sample data · original page layout</small></div>
    {header && createPortal(<div className="settings-demo-header"><h2>Settings</h2><p>Choose what you want to manage.</p><nav className="settings-demo-groups" aria-label="Settings pages">{groups.map(group => <section key={group.title} aria-label={group.title}><h3>{group.title}</h3><p>{group.description}</p><div>{group.items.map(([label, icon, to]) => <Link key={label} to={to} aria-current={selected === label ? 'page' : undefined}><Icon n={icon} size={18} />{label}</Link>)}</div></section>)}</nav></div>, header)}
    {editor && createPortal(<div className="settings-page-guide"><strong>Choose a public page</strong><span>Then select its section below. Check your changes in the live preview.</span></div>, editor)}
    {message && <div className="settings-demo-message" role="status"><span>{message}</span><button type="button" onClick={() => setMessage('')} aria-label="Dismiss preview notice"><Icon n="x" size={18} /></button></div>}
  </>;
}

createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/admin/settings']}><SettingsRefinement /><App /></MemoryRouter>);
