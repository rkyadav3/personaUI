import { studioCommand } from '../../shared/studioAssistant.js';

export const initialStudioState = (userId, workspaceId) => ({ userId, workspaceId, input: '', messages: [], review: null, result: null, error: '', busy: '', busySince: 0, historyBefore: null, historyBusy: false, historyError: '', attachments: [], saveOffer: null, saving: null });
const MAX_ATTACHMENTS = 5, MAX_SENT_TEXT = 100000, EARLIER_TEXT = 12000;
const attachmentView = ({ id, name, size, type, status, truncated, note }) => ({ id, name, size, type, status, ...(truncated ? { truncated } : {}), ...(note ? { note } : {}) });
const defaultReadFile = async file => (await import('./chatAttachments.js')).readAttachment(file);
const defaultSaveFiles = async (files, options) => (await import('./chatAttachments.js')).saveAttachments(files, options);
const browserTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } };
const turnMessages = turn => [
  { id: `${turn.id}:q`, role: 'user', text: turn.question, createdAt: turn.createdAt },
  { id: `${turn.id}:a`, role: 'assistant', text: turn.answer, createdAt: turn.createdAt, ...(turn.insights ? { insights: turn.insights } : {}) },
];
const mergeMessages = (older, newer) => {
  const seen = new Set(newer.map(message => message.id));
  return [...older.filter(message => !seen.has(message.id)), ...newer];
};

/** Reverse exchanges while keeping each question before its reply and model context chronological. */
export function studioMessageGroups(messages) {
  const groups = [];
  for (const message of messages) {
    if (message.role === 'user' || !groups.length) groups.push([]);
    groups.at(-1).push(message);
  }
  return groups.reverse();
}

/** One session belongs to one mounted owner. Late responses cannot change a newer session. */
export function createStudioSession({ userId, workspaceId, call: request, publish, onApplied, storage, timeZone = browserTimeZone(), now = Date.now, readFile = defaultReadFile, saveFiles = defaultSaveFiles }) {
  const call = (op, args = {}) => request(op, workspaceId ? { ...args, workspaceId } : args);
  let state = initialStudioState(userId, workspaceId), active = true, revision = 0, persistence = storage, attachmentCount = 0;
  // File objects and their text stay out of the published state: the UI only needs names and status.
  const files = new Map();
  let lastSent = [];
  if (persistence === undefined) { try { persistence = globalThis.sessionStorage; } catch { /* Reviews also remain on the server. */ } }
  const key = `studio-review:${userId}${workspaceId ? ':' + workspaceId : ''}`, live = version => active && revision === version;
  const update = patch => {
    if (!active) return;
    if (Object.hasOwn(patch, 'busy') && patch.busy !== state.busy) patch = { ...patch, busySince: patch.busy ? now() : 0 };
    state = { ...state, ...patch }; publish?.(state);
  };
  const setAttachment = (id, patch) => update({ attachments: state.attachments.map(item => item.id === id ? { ...item, ...patch } : item) });
  function outgoingAttachments() {
    const fresh = state.attachments.filter(item => item.status === 'ready' || item.status === 'unreadable');
    let budget = MAX_SENT_TEXT;
    const pack = (item, earlier) => {
      const entry = files.get(item.id), limit = earlier ? EARLIER_TEXT : budget, text = (entry?.text || '').slice(0, Math.max(0, Math.min(limit, budget)));
      budget -= text.length;
      return { name: item.name, type: item.type || '', text, truncated: !!item.truncated || text.length < (entry?.text || '').length, ...(earlier ? { earlier: true } : {}) };
    };
    const current = fresh.map(item => pack(item, false));
    // Files from the previous message stay readable for follow-ups such as "save it" or "what about page 2?".
    const earlier = fresh.length ? [] : lastSent.filter(item => files.has(item.id)).slice(0, MAX_ATTACHMENTS).map(item => pack(item, true));
    return { fresh, list: [...current, ...earlier] };
  }
  const remember = id => { try { if (id) persistence?.setItem(key, id); else persistence?.removeItem(key); } catch { /* Browser recovery is optional. */ } };
  const review = value => { update({ review: value }); remember(value?.id); };
  const notifyApplied = value => { if (['applied', 'partial'].includes(value.status)) onApplied?.(); };
  async function loadHistory(before) {
    update({ historyBusy: true });
    try {
      const value = await call('studio.history', before ? { before } : {});
      if (!active) return;
      if (!Array.isArray(value?.rows)) throw new Error('Admin chat history could not be loaded.');
      const messages = [...value.rows].reverse().flatMap(turnMessages);
      update({ messages: mergeMessages(messages, state.messages), historyBefore: value.nextBefore || null, historyError: '' });
      return value.rows[0]?.reviewId;
    } catch (failure) {
      if (active) update({ historyError: failure.message || 'Admin chat history could not be loaded. Please try again.' });
    } finally { if (active) update({ historyBusy: false }); }
  }
  async function refresh(id, version) {
    try {
      const value = await call('studio.review', { reviewId: id });
      if (!live(version)) return;
      review(value.review); update({ result: value.status === 'pending' ? null : value }); notifyApplied(value);
    } catch (failure) {
      if (!live(version)) return;
      if (failure.status === 404) { review(null); update({ result: null }); }
      update({ error: 'The command status could not be loaded. Check the admin page before creating a new review.' });
    }
  }
  return {
    snapshot: () => state,
    setInput: input => update({ input }),
    dispose() { active = false; revision++; files.clear(); },
    /** Read attached files in the browser so the assistant can answer from them. */
    async addFiles(list) {
      if (!active) return;
      const incoming = [...(list || [])], room = MAX_ATTACHMENTS - state.attachments.length;
      if (!incoming.length) return;
      if (room <= 0) { update({ error: `Attach up to ${MAX_ATTACHMENTS} files to one message.` }); return; }
      const added = incoming.slice(0, room).map(file => ({ id: `file:${++attachmentCount}:${now()}`, name: file.name, size: file.size, type: file.type || '', status: 'reading', file }));
      added.forEach(item => files.set(item.id, { file: item.file, text: '' }));
      update({ attachments: [...state.attachments, ...added.map(attachmentView)], error: incoming.length > room ? `Only the first ${room} file${room === 1 ? '' : 's'} were attached. Attach up to ${MAX_ATTACHMENTS} files to one message.` : '' });
      await Promise.all(added.map(async item => {
        try {
          const read = await readFile(item.file);
          if (!files.has(item.id)) return;
          files.get(item.id).text = read.text || '';
          setAttachment(item.id, { status: read.text ? 'ready' : 'unreadable', truncated: !!read.truncated, note: read.note || (read.text ? '' : 'The assistant can save this file, but cannot read its contents.') });
        } catch {
          if (files.has(item.id)) setAttachment(item.id, { status: 'unreadable', note: 'This file could not be read. You can still save it.' });
        }
      }));
    },
    removeAttachment(id) { files.delete(id); update({ attachments: state.attachments.filter(item => item.id !== id) }); },
    dismissSave() { update({ saveOffer: null, saving: state.saving?.status === 'saving' ? state.saving : null }); },
    /** Upload the offered files into Files. "knowledge" also publishes and indexes them for the persona. */
    async saveAttachments(target) {
      const offer = state.saveOffer;
      if (!active || !offer || state.saving?.status === 'saving' || !['knowledge', 'storage'].includes(target)) return;
      const chosen = offer.files.filter(item => files.has(item.id));
      if (!chosen.length) { update({ saveOffer: null, saving: { status: 'error', message: 'These files are no longer available. Attach them again to save them.' } }); return; }
      update({ saving: { status: 'saving', target, message: target === 'knowledge' ? 'Uploading and adding to AI knowledge…' : 'Uploading to Files…' }, error: '' });
      try {
        const value = await saveFiles(chosen.map(item => files.get(item.id).file), { publish: target === 'knowledge', call });
        if (!active) return;
        const names = chosen.map(item => item.name).join(', ');
        const text = target === 'knowledge'
          ? `Saved ${names} to Files and published ${chosen.length === 1 ? 'it' : 'them'} to your AI knowledge.${value?.waiting ? ` ${value.waiting} passages are still being prepared; open AI knowledge to finish syncing.` : ' Your persona can now answer from ' + (chosen.length === 1 ? 'it.' : 'them.')}`
          : `Saved ${names} to Files as a private draft. ${chosen.length === 1 ? 'It is' : 'They are'} not used by your persona until published.`;
        lastSent = lastSent.filter(item => !chosen.some(saved => saved.id === item.id));
        update({ saveOffer: null, saving: { status: 'done', target, message: text, href: '/admin/files' }, messages: [...state.messages, { id: `local:save:${now()}`, role: 'assistant', text, createdAt: new Date(now()).toISOString(), local: true }] });
        onApplied?.();
      } catch (failure) {
        if (active) update({ saving: { status: 'error', target, message: failure.message || 'The files could not be saved. Try again.' } });
      }
    },
    async recover() {
      if (!active || state.busy) return;
      const version = ++revision;
      update({ busy: 'checking' });
      let id; try { id = persistence?.getItem(key); } catch { /* Account history can still restore the latest review. */ }
      const latestReview = await loadHistory();
      if (!live(version)) return;
      id ||= latestReview;
      if (id) {
        update({ review: { id, status: 'unknown', changes: [] }, result: { status: 'unknown', results: [] } });
        await refresh(id, version);
      }
      if (live(version)) update({ busy: '' });
    },
    async loadOlder() {
      if (!active || state.historyBusy || (!state.historyBefore && !state.historyError)) return;
      await loadHistory(state.historyBefore);
    },
    async submit() {
      if (!active || state.busy) return;
      if (['running', 'unknown'].includes(state.review?.status)) { update({ error: 'Check this command’s status before creating a new review.' }); return; }
      if (state.attachments.some(item => item.status === 'reading')) { update({ error: 'Wait a moment while the attached files are read.' }); return; }
      let message; try { message = studioCommand(state.input); } catch (failure) { update({ error: failure.message }); return; }
      const outgoing = outgoingAttachments(), sentFiles = outgoing.fresh.map(attachmentView);
      const version = ++revision;
      update({ busy: 'planning', error: '', result: null, saveOffer: null, saving: null });
      try {
        if (state.review?.status === 'pending') {
          await call('studio.discard', { reviewId: state.review.id });
          if (!live(version)) return;
          review(null);
        }
        const history = state.messages.slice(-6).map(item => ({ role: item.role, text: item.text.slice(0, 3000) }));
        const messageId = `local:${version}:${now()}`;
        update({ messages: [...state.messages, { id: messageId, role: 'user', text: message, createdAt: new Date(now()).toISOString(), ...(sentFiles.length ? { files: sentFiles } : {}) }], input: '', attachments: [] });
        const value = await call('studio.prepare', { message, history, timeZone, ...(outgoing.list.length ? { attachments: outgoing.list } : {}) });
        if (!live(version)) return;
        if (sentFiles.length) lastSent = sentFiles;
        const withFiles = list => sentFiles.length ? list.map(item => item.id === `${value.turn?.id}:q` ? { ...item, files: sentFiles } : item) : list;
        const messages = value.turn
          ? withFiles([...state.messages.filter(item => item.id !== messageId), ...turnMessages(value.turn)])
          : [...state.messages.map(item => item.id === messageId ? { ...item, unsaved: !!value.historyWarning } : item), { id: `${messageId}:a`, role: 'assistant', text: value.answer || 'Review the proposed changes below.', createdAt: new Date(now()).toISOString(), ...(value.insights ? { insights: value.insights } : {}) }];
        const offerFiles = lastSent.filter(item => files.has(item.id));
        update({ messages, ...(value.historyWarning ? { historyError: value.historyWarning } : {}), ...(['knowledge', 'storage'].includes(value.saveFiles) && offerFiles.length ? { saveOffer: { target: value.saveFiles, files: offerFiles } } : {}) }); review(value.review || null);
      } catch (failure) {
        if (live(version)) {
          // Put the files back so nothing the user attached is lost when planning fails.
          update({ error: failure.message || 'The command could not be planned. Try again.', input: message, messages: state.messages.filter(item => !String(item.id).startsWith(`local:${version}:`)), attachments: [...sentFiles, ...state.attachments] });
        }
      }
      finally { if (live(version)) update({ busy: '' }); }
    },
    async approve() {
      const selected = state.review;
      if (!active || state.busy || selected?.status !== 'pending' || !selected.changes?.length) return;
      if (selected.expiresAt && Date.parse(selected.expiresAt) <= now()) { update({ error: 'This review has expired. Send a new command to review current data.' }); return; }
      const version = ++revision;
      update({ busy: 'applying', error: '' });
      try {
        const value = await call('studio.apply', { reviewId: selected.id, approved: true });
        if (!live(version)) return;
        review({ ...selected, status: value.status }); update({ result: value }); notifyApplied(value);
      } catch (failure) {
        if (!live(version)) return;
        update({ error: failure.message || 'The change could not be confirmed.', result: { reviewId: selected.id, status: 'unknown', results: [], warning: 'Check this command’s status before creating a new draft.' } }); review({ ...selected, status: 'unknown' });
        await refresh(selected.id, version);
      } finally { if (live(version)) update({ busy: '' }); }
    },
    async discard() {
      if (!active || state.busy || state.review?.status !== 'pending') return;
      const version = ++revision, id = state.review.id;
      update({ busy: 'discarding', error: '' });
      try {
        const value = await call('studio.discard', { reviewId: id });
        if (live(version)) { review(null); update({ result: value }); }
      } catch (failure) { if (live(version)) update({ error: failure.message || 'This review could not be discarded.' }); }
      finally { if (live(version)) update({ busy: '' }); }
    },
    async checkStatus() {
      if (!active || state.busy || !state.review?.id) return;
      const version = ++revision, id = state.review.id;
      update({ busy: 'checking', error: '' });
      await refresh(id, version);
      if (live(version)) update({ busy: '' });
    },
  };
}
