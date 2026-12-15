import { useState } from 'react';
import { api } from '../lib/api.js';
import { clearSessionCache } from '../lib/sessionCache.js';
import { Notice } from './Loading.jsx';
import Icon from './portfolio/Icon.jsx';

/** Compact profile switcher for the account menu: one row per profile, the current one ticked. */
export default function WorkspaceSwitcher({ data }) {
  const [busy, setBusy] = useState(''), [failure, setFailure] = useState('');
  async function choose(id) {
    if (busy || id === data.workspace.id) return;
    setBusy(id); setFailure('');
    try { await api('workspace.switch', { workspaceId: id }); clearSessionCache(); window.location.assign('/admin'); }
    catch (err) { setFailure(err.message); setBusy(''); }
  }
  return <div className="workspace-switcher" role="group" aria-label="Switch profile">
    <span className="workspace-switcher-label">Switch profile</span>
    {data.workspaces.map(workspace => { const current = workspace.id === data.workspace.id; return <button type="button" key={workspace.id} className={current ? 'current' : ''} aria-current={current || undefined} disabled={!!busy} onClick={() => choose(workspace.id)}>
      <span className="workspace-switcher-avatar" aria-hidden="true">{String(workspace.name || 'P').slice(0, 1).toUpperCase()}</span>
      <span className="workspace-switcher-name">{workspace.name || 'Unnamed profile'}{current && <small>{data.workspace.type === 'organization' ? 'Organization' : 'Individual'} · {data.role}</small>}</span>
      {busy === workspace.id ? <span className="workspace-switcher-spin" aria-label="Opening" /> : current && <Icon n="check" size={15} />}
    </button>; })}
    <Notice kind="error">{failure}</Notice>
  </div>;
}
