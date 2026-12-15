import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Progress as GlassProgress, Stat } from 'open-glass-ui';
// Loading and Notice live in a tiny module with no UI-kit dependency, so the public home page and the
// route-level Suspense fallback do not pull open-glass-ui into the first download.
export { Loading, Notice } from './Loading.jsx';
import '../styles/loading.css';

export function Skeleton({ label = 'Opening your workspace…', rows = 3 }) {
  return <div className="ui-skeleton" role="status" aria-live="polite"><span className="ui-skeleton-label">{label}</span><div className="ui-skeleton-block ui-skeleton-title" aria-hidden="true" />{Array.from({ length: rows }, (_, i) => <div key={i} className="ui-skeleton-row" aria-hidden="true"><div className="ui-skeleton-block" /><div className="ui-skeleton-block" /></div>)}</div>;
}
export function Busy({ label = 'Working…', progress }) {
  const value = Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : undefined;
  return <div className="ui-busy" role="status" aria-live="polite"><span>{label}{value !== undefined ? ` · ${Math.round(value)}%` : ''}</span><progress aria-label={label} max={100} value={value} /></div>;
}

const TONE = { published: 'positive', active: 'positive', draft: 'warning', expired: 'warning', revoked: 'warning', used: 'warning', 'used up': 'warning' };
export const Pill = ({ status }) => <Badge tone={TONE[status] || 'neutral'}>{status}</Badge>;

/** items: [{ n, label, sub }] */
export const Stats = ({ items }) => (
  <div className="stats">
    {items.map(i => <Stat key={i.label} className="stat-glass" label={i.label} value={i.n} change={i.sub} />)}
  </div>
);

/** parts: strings or { label, onClick }. The last part is emphasised. */
export function Crumbs({ parts }) {
  return (
    <div className="crumbs">
      {parts.map((p, i) => {
        const last = i === parts.length - 1, label = typeof p === 'string' ? p : p.label;
        return (
          <span key={i}>
            {i > 0 && ' / '}
            {last ? <b>{label}</b> : p.onClick ? <button onClick={p.onClick}>{label}</button> : label}
          </span>
        );
      })}
    </div>
  );
}


export const Progress = ({ value, label = 'Progress' }) => <GlassProgress label={label} value={Math.round(Math.min(1, value) * 100)} max={100} />;

/** Small confirm popover (replaces Streamlit's st.popover): click, read the warning, confirm. */
export function Confirm({ label, warn, confirmLabel = 'Yes, delete', onConfirm, className = 'btn danger' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <span className="pop" ref={ref}>
      <Button variant={className.includes('danger') ? 'danger' : 'secondary'} size="small" onClick={() => setOpen(o => !o)} aria-expanded={open}>{label}</Button>
      {open && (
        <div className="box">
          <span className="muted">{warn}</span>
          <Button variant="danger" size="small" onClick={async () => { setOpen(false); await onConfirm(); }}>{confirmLabel}</Button>
        </div>
      )}
    </span>
  );
}

export const Field = ({ label, children }) => <label className="f">{label}{children}</label>;
