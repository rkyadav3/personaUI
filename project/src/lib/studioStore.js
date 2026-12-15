// The Studio assistant session lives here, outside the Overview page, so a request keeps running and the
// conversation, draft and attachments stay put while the user visits other dashboard pages or browser tabs.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { createStudioSession } from './studioSession.js';

const sessions = new Map();
const draftKey = key => `studio-draft:${key}`;

function entryFor(userId, workspaceId, call) {
  const key = `${userId || ''}:${workspaceId || ''}`;
  let entry = sessions.get(key);
  if (entry && entry.call === call) return entry;
  entry?.session.dispose();
  // A different signed-in user never sees another user's conversation.
  for (const [other, value] of sessions) if (!other.startsWith(`${userId || ''}:`)) { value.session.dispose(); sessions.delete(other); }
  const listeners = new Set(), handlers = { onApplied: null };
  let draft = '';
  const session = createStudioSession({
    userId, workspaceId, call,
    publish: state => {
      if (state.input !== draft) { draft = state.input; try { if (draft) sessionStorage.setItem(draftKey(key), draft); else sessionStorage.removeItem(draftKey(key)); } catch { /* Drafts are optional. */ } }
      listeners.forEach(listener => listener());
    },
    // While Overview is closed nobody holds its reload, so tell the rest of the dashboard instead.
    onApplied: () => { if (handlers.onApplied) handlers.onApplied(); else { window.dispatchEvent(new Event('studio-changed')); window.dispatchEvent(new Event('enquiries-changed')); } },
  });
  try { const saved = sessionStorage.getItem(draftKey(key)); if (saved) { draft = saved; session.setInput(saved); } } catch { /* Drafts are optional. */ }
  entry = { key, call, session, listeners, handlers, recovered: false, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); } };
  sessions.set(key, entry);
  return entry;
}

/** Shared assistant session for this user and workspace. Mounting again reuses it instead of starting over. */
export function useStudioSession({ userId, workspaceId, call = api, onApplied }) {
  const entry = useMemo(() => entryFor(userId, workspaceId, call), [userId, workspaceId, call]);
  const state = useSyncExternalStore(entry.subscribe, entry.session.snapshot, entry.session.snapshot);
  const applied = useRef(onApplied);
  applied.current = onApplied;
  useEffect(() => {
    const handler = () => applied.current?.();
    entry.handlers.onApplied = handler;
    if (!entry.recovered) { entry.recovered = true; entry.session.recover(); }
    return () => { if (entry.handlers.onApplied === handler) entry.handlers.onApplied = null; };
  }, [entry]);
  return [state, entry.session];
}
