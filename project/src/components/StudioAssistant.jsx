import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { STUDIO_SHORTCUTS } from '../../shared/studio.js';
import { studioCatalog } from '../../shared/studioAssistant.js';
import { expandStudioCommand, matchStudioCommands, studioCommands, studioGuide, studioInputTip, studioTips, unfilledPlaceholder } from '../../shared/studioGuide.js';
import { createStudioSession, initialStudioState, studioMessageGroups } from '../lib/studioSession.js';
import Icon from './portfolio/Icon.jsx';
import AdminDialog from './AdminDialog.jsx';
import { Loading } from './Ui.jsx';
import '../styles/studioAssistant.css';
import { AnalyticsPanels } from './AdminActivity.jsx';

function Value({ value }) {
  const text = value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
  return text.length > 2000 ? <details className="studio-review-value"><summary>{text.slice(0, 180)}… View full value</summary><pre>{text}</pre></details> : <pre className="studio-review-value">{text}</pre>;
}

export function StudioReview({ review, busy, onApprove, onDiscard }) {
  if (!review) return null;
  const pending = review.status === 'pending', expired = review.expiresAt && Date.parse(review.expiresAt) <= Date.now();
  return <section className="studio-review" aria-labelledby="studio-review-heading">
    <header><div><span className="studio-assistant-kicker">Proposed changes</span><h2 id="studio-review-heading">Review before applying</h2></div><span className="studio-review-status">{expired && pending ? 'Expired' : review.status}</span></header>
    <p className="studio-review-intro">{pending ? 'Check each change below. Nothing is applied until you choose Approve and apply.' : 'This saved review is shown for reference. Check its result below.'}</p>
    <div className="studio-review-changes">{review.changes.map(change => <article className={`studio-review-change ${change.kind}`} key={change.id}>
      <h3><span>{change.kind === 'delete' ? '−' : change.kind === 'create' ? '+' : '↔'}</span>{change.title}</h3>
      {change.warning && <p className="studio-review-warning">{change.warning}</p>}
      {change.affected?.length > 0 && <ul className="studio-review-affected">{change.affected.map(item => <li key={item.label}>{item.count} {item.label}</li>)}</ul>}
      {change.fields.length > 0 && <div className="studio-review-table" role="table" aria-label={change.title}>
        <div className="studio-review-row heading" role="row"><span role="columnheader">Field</span><span role="columnheader">Before</span><span role="columnheader">After</span></div>
        {change.fields.map(field => <div className="studio-review-row" role="row" key={field.path}><span className="studio-review-field" role="cell">{field.path}</span><div role="cell"><Value value={field.before} /></div><div role="cell"><Value value={field.after} /></div></div>)}
      </div>}
    </article>)}</div>
    {pending && <footer><p>{expired ? 'This draft has expired. Send a new command to review current data.' : 'You can discard this draft or send another command to revise it.'}</p><div><button type="button" className="btn" onClick={onDiscard} disabled={!!busy}>Discard</button><button type="button" className="btn primary" onClick={onApprove} disabled={!!busy || expired || !review.changes.length}>{busy === 'applying' ? 'Applying…' : 'Approve and apply'}</button></div></footer>}
  </section>;
}

export function StudioApproval({ review, busy, error, onApprove, onDiscard }) {
  const [open, setOpen] = useState(true);
  const titleId = useId();
  if (!review) return null;
  if (review.status !== 'pending') return <details className="studio-saved-review"><summary>View saved changes</summary><StudioReview review={review} /></details>;
  const summary = [['create', 'addition'], ['update', 'update'], ['delete', 'deletion']].map(([kind, label]) => {
    const count = review.changes.filter(change => change.kind === kind).length;
    return count ? `${count} ${label}${count === 1 ? '' : 's'}` : null;
  }).filter(Boolean).join(', ');
  return <>
    <button type="button" className="btn studio-review-reopen" onClick={() => setOpen(true)} disabled={!!busy}><Icon n="layers" size={18} />Review proposed changes<span>{review.changes.length}</span></button>
    {open && <AdminDialog titleId={titleId} onClose={() => setOpen(false)} busy={!!busy} closeLabel="Close proposed changes">
      <header className="admin-dialog-header"><span className="admin-eyebrow">Approval required</span><h2 id={titleId}>Proposed changes</h2><p>The assistant has prepared {summary || 'a draft'}. Review the summary and details before applying.</p></header>
      <div className="studio-change-summary"><h3>What will change</h3><ul>{review.changes.map(change => <li key={change.id}><Icon n={change.kind === 'create' ? 'plus' : change.kind === 'delete' ? 'x' : 'refresh'} size={17} /><span>{change.title}</span></li>)}</ul></div>
      {error && <p className="studio-assistant-error" role="alert">{error}</p>}
      <StudioReview review={review} busy={busy} onApprove={onApprove} onDiscard={onDiscard} />
    </AdminDialog>}
  </>;
}

export function StudioResult({ result, onCheck, busy }) {
  if (!result) return null;
  return <section className={`studio-result ${result.status}`} aria-label="Command result" role="status">
    <h2>{result.status === 'applied' ? 'Changes applied' : result.status === 'partial' ? 'Some changes completed' : result.status === 'cancelled' ? 'Draft discarded' : result.status === 'running' || result.status === 'unknown' ? 'Checking this command' : 'Command needs attention'}</h2>
    {result.warning && <p>{result.warning}</p>}
    {result.status === 'running' && <p>This command is running or was interrupted. Check its status and the linked admin pages before creating a new draft.</p>}
    {!!result.results?.length && <ul>{result.results.map((item, index) => <li key={index}><span className={`studio-result-dot ${item.status}`} />{item.href ? <Link to={item.href}>{item.title}</Link> : item.title}<small>{item.status.replace(/_/g, ' ')}</small>{item.warning && <p>{item.warning}</p>}</li>)}</ul>}
    {['running', 'unknown'].includes(result.status) && <button type="button" className="btn" onClick={onCheck} disabled={!!busy}>Check status</button>}
  </section>;
}

function AssistantText({ text = '' }) {
  return <div className="assistant-readable-text">{String(text).split(/\n\s*\n/).map((paragraph, index) => { const lines = paragraph.split('\n'); return lines.every(line => /^\s*[-*]\s/.test(line)) ? <ul key={index}>{lines.map((line, n) => <li key={n}>{line.replace(/^\s*[-*]\s/, '')}</li>)}</ul> : <p key={index}>{paragraph}</p>; })}</div>;
}
// Each overview shortcut opens the matching command template, so the label and the text always agree.
const SHORTCUT_COMMANDS = { 'Create a new template': '/template', 'Write a post': '/post', 'Update my persona': '/greeting', 'Organize my files': '/folder' };
const TOUR_KEY = 'studio-assistant-tour-done';
const tourDone = () => { try { return globalThis.localStorage?.getItem(TOUR_KEY) === '1'; } catch { return true; } };

/** Put the cursor on the first [placeholder] so the user can type over it straight away. */
function focusPlaceholder(input, text) {
  if (!input) return;
  input.focus();
  const start = text.search(/\[[^\]\n]{1,40}\]/);
  requestAnimationFrame(() => {
    try {
      if (start < 0) input.setSelectionRange(text.length, text.length);
      else input.setSelectionRange(start, text.indexOf(']', start) + 1);
    } catch { /* Some inputs do not support selection. */ }
  });
}

export function StudioTour({ onDismiss, onShowGuide }) {
  return <section className="studio-tour" aria-labelledby="studio-tour-heading">
    <header><span className="studio-assistant-kicker">Quick start</span><h2 id="studio-tour-heading">Manage your site by asking</h2></header>
    <ol>
      <li><strong>Ask or type /</strong><span>Describe what you want in plain words, or type <kbd>/</kbd> to pick a ready command such as <code>/event</code>.</span></li>
      <li><strong>Fill the [brackets]</strong><span>Templates highlight the details to add, like a title, date or price.</span></li>
      <li><strong>Review, then approve</strong><span>You see every change before and after. Nothing is saved until you choose Approve and apply.</span></li>
      <li><strong>Ask how or what</strong><span>Questions like <q>How do I add an event?</q> or <q>Which posts are drafts?</q> only read your data. Type <code>/how</code> for step-by-step help.</span></li>
    </ol>
    <footer><button type="button" className="btn small" onClick={onShowGuide}>Show commands and tips</button><button type="button" className="btn small primary" onClick={onDismiss}>Got it</button></footer>
  </section>;
}

export function StudioGuide({ user, open, onToggle, onUse, disabled }) {
  const groups = studioGuide(user), [tab, setTab] = useState(groups[0]?.id);
  const group = groups.find(item => item.id === tab) || groups[0];
  return <details className="studio-guide" open={open} onToggle={event => onToggle(event.currentTarget.open)}>
    <summary><Icon n="book" size={17} />Commands, examples and tips</summary>
    <div className="studio-guide-body">
      <section aria-label="Slash commands"><h3>Slash commands</h3><p className="studio-guide-note">Type <kbd>/</kbd> in the box above, or choose one here.</p>
        <div className="studio-guide-commands">{studioCommands(user).filter(item => item.template).map(item => <button type="button" key={item.command} disabled={disabled} onClick={() => onUse(item.template)}><code>{item.command}</code><span>{item.label}</span></button>)}</div>
      </section>
      {group && <section aria-label="Example requests"><h3>Example requests</h3>
        <div className="studio-guide-tabs" role="tablist" aria-label="Example areas">{groups.map(item => <button type="button" role="tab" key={item.id} aria-selected={item.id === group.id} className={item.id === group.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
        <ul className="studio-guide-examples" role="tabpanel">{group.examples.map(example => <li key={example}><button type="button" disabled={disabled} onClick={() => onUse(example)}>{example}</button></li>)}</ul>
      </section>}
      <section aria-label="Tips for precise results"><h3>Tips for precise results</h3>
        <ul className="studio-guide-tips">{studioTips(user).map(tip => <li key={tip.title}><strong>{tip.title}</strong><span>{tip.text}</span></li>)}</ul>
      </section>
    </div>
  </details>;
}

export function StudioConversation({ messages, historyBefore, historyBusy, historyError, busy, onLoadOlder }) {
  const box = useRef(null);
  const latestId = messages.at(-1)?.id;
  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [latestId]);
  return <section className="studio-chat-history" aria-label="Admin chat history">
    <header><h2>Chat history</h2><span>Newest first</span></header>
    {historyError && <div className="studio-assistant-error" role="alert"><p>{historyError}</p><button type="button" className="btn" onClick={onLoadOlder} disabled={historyBusy}>Retry loading history</button></div>}
    <div ref={box} className="studio-admin-conversation" role="log" aria-label="Admin assistant conversation" aria-live="polite" aria-relevant="additions" aria-busy={historyBusy || busy === 'planning'} tabIndex={0}>
      {busy === 'planning' && <p className="studio-assistant-wait" role="status">Reading the relevant admin records and preparing your review…</p>}
      {studioMessageGroups(messages).map((group, index) => <div className="studio-chat-exchange" key={group[0].id || index}>
        {group.map((message, number) => <article className={message.role} key={message.id || number}><span>{message.role === 'user' ? 'You' : 'Studio assistant'}{message.createdAt && <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>}</span><AssistantText text={message.text} /><AnalyticsPanels data={message.insights} />{message.unsaved && <small className="studio-chat-unsaved">This exchange was not saved to history.</small>}</article>)}
      </div>)}
      {historyBusy && <Loading compact label="Loading chat history…" />}
      {!messages.length && !historyBusy && !historyError && busy !== 'planning' && <p className="studio-chat-empty">Your conversations will appear here. Send a message to get started.</p>}
      {historyBefore && <button type="button" className="btn studio-history-more" onClick={onLoadOlder} disabled={historyBusy}>Load older messages</button>}
    </div>
  </section>;
}

export default function StudioAssistant({ user, focusCommand, onApplied, call = api }) {
  const workspaceId = user?.workspaceEnabled ? user.activeWorkspaceId : undefined;
  const [state, setState] = useState(() => initialStudioState(user?.id, workspaceId));
  const inputRef = useRef(null), session = useRef(null), applied = useRef(onApplied);
  applied.current = onApplied;
  const { input, messages, review, result, error, busy, historyBefore, historyBusy, historyError } = state.userId === user?.id && state.workspaceId === workspaceId ? state : initialStudioState(user?.id, workspaceId);
  const setInput = value => session.current?.setInput(value);
  const [hint, setHint] = useState(''), [active, setActive] = useState(0), [guideOpen, setGuideOpen] = useState(false), [tour, setTour] = useState(() => !tourDone());
  const matches = busy ? [] : matchStudioCommands(input, user);
  const coach = busy ? '' : studioInputTip(input, user);
  const canAskKnowledge = studioCommands(user).some(item => item.command === '/ai');
  const menuOpen = matches.length > 0;
  const useText = text => { setInput(text); setHint(''); focusPlaceholder(inputRef.current, text); };
  const choose = item => { if (!item.template) { setInput(''); setGuideOpen(true); setHint(''); return; } useText(item.template); };
  const dismissTour = () => { setTour(false); try { globalThis.localStorage?.setItem(TOUR_KEY, '1'); } catch { /* The tour can show again. */ } };
  const onKeyDown = event => {
    if (!menuOpen) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length); }
    else if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); choose(matches[Math.min(active, matches.length - 1)]); }
    else if (event.key === 'Escape') { event.preventDefault(); setInput(''); }
  };
  useEffect(() => { if (focusCommand) inputRef.current?.focus(); }, [focusCommand]);
  useEffect(() => {
    const current = createStudioSession({ userId: user?.id, workspaceId, call, publish: setState, onApplied: () => applied.current?.() });
    session.current = current; setState(current.snapshot()); current.recover();
    return () => { current.dispose(); if (session.current === current) session.current = null; };
  }, [user?.id, workspaceId, call]);
  const submit = event => {
    event.preventDefault();
    const command = expandStudioCommand(input, user);
    if (command) { choose(command.template ? { ...command, template: command.text } : command); return; }
    if (input.trim().startsWith('/') && !/\s/.test(input.trim())) { setHint(`“${input.trim()}” is not a command. Type / to see the list, or describe what you want in your own words.`); return; }
    const missing = unfilledPlaceholder(input);
    if (missing) { setHint(`Replace ${missing} with your details before sending.`); focusPlaceholder(inputRef.current, input); return; }
    setHint(''); session.current?.submit();
  };
  return <>
    <form className="studio-command" onSubmit={submit} aria-busy={busy === 'planning'}>
      <Icon n="spark" size={24} /><label className="studio-sr-only" htmlFor="studio-command-input">What would you like to do?</label>
      <input id="studio-command-input" ref={inputRef} aria-label="What would you like to do?" value={input} onChange={event => { setInput(event.target.value); setActive(0); if (hint) setHint(''); }} onKeyDown={onKeyDown} maxLength={2000} placeholder="Ask in your words, or type / for commands" autoComplete="off" disabled={!!busy} role="combobox" aria-expanded={menuOpen} aria-controls="studio-command-menu" aria-autocomplete="list" aria-activedescendant={menuOpen ? `studio-command-${Math.min(active, matches.length - 1)}` : undefined} aria-describedby="studio-command-hint" />
      <Link className="studio-attach" to="/admin/files?tab=upload" aria-label="Upload files" title="Upload files"><Icon n="attachment" size={21} /></Link>
      <button type="submit" className="studio-command-send" disabled={!!busy || !input.trim()} aria-label="Plan changes"><Icon n="send" size={20} /></button>
      {menuOpen && <ul id="studio-command-menu" className="studio-command-menu" role="listbox" aria-label="Commands">{matches.map((item, index) => <li key={item.command} id={`studio-command-${index}`} role="option" aria-selected={index === active} className={index === active ? 'active' : ''} onMouseDown={event => { event.preventDefault(); choose(item); }} onMouseEnter={() => setActive(index)}><Icon n={item.icon} size={16} /><code>{item.command}</code><span>{item.label}</span></li>)}</ul>}
    </form>
    <p id="studio-command-hint" className={`studio-command-hint${hint ? ' warn' : ''}`} role={hint ? 'alert' : undefined}>{hint || coach || 'Tip: type / for commands. Use ↑ ↓ and Enter to pick one, then fill in the [brackets].'}</p>
    {tour && <StudioTour onDismiss={dismissTour} onShowGuide={() => { dismissTour(); setGuideOpen(true); }} />}
    <div className="studio-suggestions"><p>Try something like:</p><div>{STUDIO_SHORTCUTS.map(item => { const command = expandStudioCommand(SHORTCUT_COMMANDS[item.label] || '', user); return command && <button type="button" key={item.label} className="studio-shortcut" disabled={!!busy} onClick={() => useText(command.template)}><Icon n={item.icon} size={18} /><span>{item.label}</span></button>; })}</div></div>
    <div className="studio-insight-prompts"><button type="button" className="btn small" disabled={!!busy} onClick={() => useText('Explain my sales, earnings, views and persona conversations')}>Explain my activity</button><button type="button" className="btn small" disabled={!!busy} onClick={() => useText('Show my paid sales trend for the last 30 days and explain what it means')}>Show sales trend</button>{canAskKnowledge && <button type="button" className="btn small" disabled={!!busy} onClick={() => useText('How much of my AI knowledge is ready, and what should I publish or sync next?')}>Check my AI knowledge</button>}<button type="button" className="btn small" disabled={!!busy} onClick={() => setGuideOpen(true)}>All commands</button></div>
    <StudioGuide user={user} open={guideOpen} onToggle={setGuideOpen} onUse={useText} disabled={!!busy} />
    <div className="studio-assistant-output">
      <StudioConversation messages={messages} historyBefore={historyBefore} historyBusy={historyBusy} historyError={historyError} busy={busy} onLoadOlder={() => session.current?.loadOlder()} />
      {error && <p className="studio-assistant-error" role="alert">{error}</p>}
      <StudioApproval key={`${user?.id}-${review?.id}`} review={review} busy={busy} error={error} onApprove={() => session.current?.approve()} onDiscard={() => session.current?.discard()} />
      <StudioResult result={result} busy={busy} onCheck={() => session.current?.checkStatus()} />
      <details className="studio-assistant-skills"><summary>What can I manage?</summary><div>{studioCatalog(user).map(item => <Link key={item.entity} to={item.href}><strong>{item.label}</strong><small>{item.modes.join(' · ')}</small></Link>)}</div></details>
    </div>
  </>;
}
