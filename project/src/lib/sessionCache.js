// Tiny per-tab cache (sessionStorage) for values that make the Studio shell wait, such as the current
// profile. It is only a head start: the real value is always fetched again and replaces it.
const PREFIX = 'studio-cache:';
export function readSessionCache(key) {
  try { const raw = globalThis.sessionStorage?.getItem(PREFIX + key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function writeSessionCache(key, value) {
  try { if (value == null) globalThis.sessionStorage?.removeItem(PREFIX + key); else globalThis.sessionStorage?.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}
export function clearSessionCache() {
  try { const store = globalThis.sessionStorage; if (!store) return; for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key); } catch { /* ignore */ }
}
