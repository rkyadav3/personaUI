import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/site-logo.css';

// The platform logo shown on every public page. It always leads back to the home page (the members directory).
// Its name and colour come from Main site settings (site name and accent), read once per visit from
// /api/home?brand=1 and kept in sessionStorage so later pages draw it straight away.
const FALLBACK = { name: 'Persona', accent: '#168032' };
const KEY = 'persona-site-brand';
let cached = null, pending = null;

function readStored() {
  try { const value = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return value?.name ? value : null; } catch { return null; }
}
function clean(value) {
  const name = typeof value?.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 80) : FALLBACK.name;
  const accent = /^#[0-9a-f]{6}$/i.test(value?.accent || '') ? value.accent : FALLBACK.accent;
  return { name, accent };
}
/** The home page already has the brand, so it hands it over here instead of a second request. */
export function rememberSiteBrand(value) {
  cached = clean(value);
  try { sessionStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* private mode */ }
}
function loadBrand() {
  if (cached) return Promise.resolve(cached);
  pending ||= fetch('/api/home?brand=1').then(r => (r.ok ? r.json() : null)).then(value => {
    if (value) rememberSiteBrand(value);
    return cached || FALLBACK;
  }, () => cached || FALLBACK).finally(() => { pending = null; });
  return pending;
}
export function useSiteBrand(given) {
  const [brand, setBrand] = useState(() => (given ? clean(given) : cached || (cached = readStored()) || FALLBACK));
  useEffect(() => {
    if (given) return undefined;
    let live = true;
    loadBrand().then(value => { if (live) setBrand(value); });
    return () => { live = false; };
  }, [given]);
  return given ? clean(given) : brand;
}

/**
 * name/accent: pass them when the page already knows them (home page).
 * compact: badge only, the name stays for screen readers.
 * inert: draw it without a link (editor previews, where links must not navigate).
 */
export default function SiteLogo({ name, accent, compact = false, inert = false, className = '' }) {
  const brand = useSiteBrand(name ? { name, accent } : null);
  const initial = (brand.name.match(/[\p{L}\p{N}]/u) || ['P'])[0].toUpperCase();
  const body = <>
    <span className="site-logo-mark" aria-hidden="true">{initial}</span>
    <span className={compact ? 'site-logo-name sr-only' : 'site-logo-name'}>{brand.name}</span>
  </>;
  const props = { className: `site-logo${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`, style: { '--site-logo-accent': brand.accent } };
  if (inert) return <span {...props}>{body}</span>;
  return <Link to="/" {...props} aria-label={`${brand.name} — all profiles`} title={`${brand.name} — all profiles`}>{body}</Link>;
}

/** For pages without a header of their own: the logo in the top-left corner. */
export function SiteLogoBar({ className = '' }) {
  return <div className={`site-logo-bar${className ? ` ${className}` : ''}`}><SiteLogo /></div>;
}
