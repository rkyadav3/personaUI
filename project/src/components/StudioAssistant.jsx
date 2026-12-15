import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { STUDIO_SHORTCUTS } from '../../shared/studio.js';
import { studioCatalog } from '../../shared/studioAssistant.js';
import { expandStudioCommand, matchStudioCommands, studioCommands, studioInputTip, unfilledPlaceholder } from '../../shared/studioGuide.js';
import { studioMessageGroups } from '../lib/studioSession.js';
import { useStudioSession } from '../lib/studioStore.js';
import { fmtSize } from '../lib/format.js';
import Icon from './portfolio/Icon.jsx';
import AdminDialog from './AdminDialog.jsx';
import '../styles/studioAssistant.css';
import { AnalyticsPanels } from './AdminActivity.jsx';
import StudioHelp from './StudioHelp.jsx';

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

export function StudioTour({ onDismiss }) {
  return <section className="studio-tour" aria-labelledby="studio-tour-heading">
    <header><span className="studio-assistant-kicker">Quick start</span><h2 id="studio-tour-heading">Manage your site by asking</h2></header>
    <ol>
      <li><strong>Ask or type /</strong><span>Describe what you want in plain words, or type <kbd>/</kbd> to pick a ready command such as <code>/event</code>.</span></li>
      <li><strong>Fill the [brackets]</strong><span>Templates highlight the details to add, like a title, date or price.</span></li>
      <li><strong>Review, then approve</strong><span>You see every change before and after. Nothing is saved until you choose Approve and apply.</span></li>
      <li><strong>Ask how or what</strong><span>Questions like <q>How do I add an event?</q> or <q>Which posts are drafts?</q> only read your data. Type <code>/how</code> for step-by-step help.</span></li>
    </ol>
    <footer><span className="studio-tour-help">Tap the help button by the message box any time for commands, examples and tips.</span><button type="button" className="btn small primary" onClick={onDismiss}>Got it</button></footer>
  </section>;
}

const THINKING_STEPS = {
  planning: ['Reading your message', 'Choosing the right admin areas', 'Reading the relevant records', 'Drafting the answer', 'Checking everything before you review'],
  files: ['Reading your attached files', 'Finding the parts that answer you', 'Writing the answer'],
  applying: ['Applying the approved changes', 'Saving each change', 'Confirming the results'],
  checking: ['Loading your recent chats', 'Checking the latest review'],
  discarding: ['Discarding the draft'],
};

/** Animated status so a long request never looks frozen: dots, a changing step and the seconds waited. */
export function StudioThinking({ busy, since, withFiles }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const steps = THINKING_STEPS[busy === 'planning' && withFiles ? 'files' : busy] || THINKING_STEPS.planning;
  const seconds = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  const step = steps[Math.min(steps.length - 1, Math.floor(seconds / 4))];
  return <div className="studio-thinking" role="status" aria-live="polite">
    <span className="studio-thinking-orb" aria-hidden="true"><Icon n="spark" size={15} /></span>
    <div><strong>{step}<span className="studio-thinking-dots" aria-hidden="true"><i /><i /><i /></span></strong>
      <small>{seconds >= 3 ? `${seconds}s · ` : ''}{seconds >= 20 ? 'Still working. Larger requests and files take a little longer.' : 'You can open other pages. This keeps running.'}</small></div>
    <span className="studio-thinking-bar" aria-hidden="true" />
  </div>;
}

function FileChips({ files, onRemove }) {
  if (!files?.length) return null;
  return <ul className="studio-file-chips" aria-label="Attached files">{files.map(file => <li key={file.id} className={file.status} title={file.note || file.name}>
    <span className="studio-file-icon" aria-hidden="true">{file.status === 'reading' ? <span className="studio-spinner" /> : <Icon n="file" size={15} />}</span>
    <span className="studio-file-name">{file.name}<small>{file.status === 'reading' ? 'Reading…' : file.status === 'unreadable' ? 'Save only' : `${fmtSize(file.size)}${file.truncated ? ' · first part read' : ''}`}</small></span>
    {onRemove && <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onRemove(file.id)}><Icon n="x" size={13} /></button>}
  </li>)}</ul>;
}

export function StudioSaveOffer({ offer, saving, onSave, onDismiss }) {
  if (!offer && !saving) return null;
  if (!offer) return <p className={`studio-save-status ${saving.status}`} role={saving.status === 'error' ? 'alert' : 'status'}>{saving.status === 'saving' && <span className="studio-spinner" aria-hidden="true" />}{saving.message}{saving.status === 'done' && <Link to={saving.href || '/admin/files'}>Open Files</Link>}{saving.status !== 'saving' && <button type="button" className="btn small" onClick={onDismiss}>Close</button>}</p>;
  const busy = saving?.status === 'saving', knowledge = offer.target === 'knowledge';
  return <section className="studio-save-offer" aria-label="Save attached files">
    <div><strong>{knowledge ? 'Add to your AI knowledge?' : 'Save to Files?'}</strong><p>{knowledge ? 'The files are uploaded to Files, published and indexed so your persona can answer from them.' : 'The files are uploaded to Files as private drafts. Your persona does not use them until you publish them.'}</p><FileChips files={offer.files} /></div>
    {saving?.status === 'error' && <p className="studio-assistant-error" role="alert">{saving.message}</p>}
    <footer>{busy ? <span className="studio-save-progress"><span className="studio-spinner" aria-hidden="true" />{saving.message}</span> : <>
      <button type="button" className="btn small" onClick={onDismiss}>Not now</button>
      <button type="button" className={`btn small${knowledge ? '' : ' primary'}`} onClick={() => onSave('storage')}>Save to Files only</button>
      <button type="button" className={`btn small${knowledge ? ' primary' : ''}`} onClick={() => onSave('knowledge')}>Save to AI knowledge</button>
    </>}</footer>
  </section>;
}

export function StudioConversation({ messages, historyBefore, historyBusy, historyError, busy, busySince, onLoadOlder }) {
  const box = useRef(null);
  const latestId = messages.at(-1)?.id, groups = studioMessageGroups(messages);
  const thinking = busy === 'planning', pendingFiles = thinking && !!messages.at(-1)?.files?.length;
  // Newest exchange is first: keep the list scrolled to the top and bring it into view when a new one starts.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    element.scrollTop = 0;
    const top = element.getBoundingClientRect().top;
    if (latestId && (top < 0 || top > window.innerHeight - 120)) element.closest('.studio-chat-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [latestId]);
  return <section className="studio-chat-history" aria-label="Admin chat history">
    <header><h2>Chat history</h2><span>Newest first</span></header>
    {historyError && <div className="studio-assistant-error" role="alert"><p>{historyError}</p><button type="button" className="btn" onClick={onLoadOlder} disabled={historyBusy}>Retry loading history</button></div>}
    <div ref={box} className="studio-admin-conversation" role="log" aria-label="Admin assistant conversation" aria-live="polite" aria-relevant="additions" aria-busy={historyBusy || thinking} tabIndex={0}>
      {thinking && !groups.length && <StudioThinking busy={busy} since={busySince} withFiles={pendingFiles} />}
      {groups.map((group, index) => <div className={`studio-chat-exchange${index === 0 ? ' latest' : ''}`} key={group[0].id || index}>
        {group.map((message, number) => <article className={message.role} key={message.id || number}><span>{message.role === 'user' ? 'You' : 'Studio assistant'}{message.createdAt && <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>}</span><AssistantText text={message.text} /><FileChips files={message.files} /><AnalyticsPanels data={message.insights} />{message.unsaved && <small className="studio-chat-unsaved">This exchange was not saved to history.</small>}</article>)}
        {index === 0 && thinking && group.at(-1)?.role === 'user' && <StudioThinking busy={busy} since={busySince} withFiles={pendingFiles} />}
      </div>)}
      {historyBusy && <div className="studio-chat-skeleton" role="status" aria-label="Loading chat history"><i /><i /><i /></div>}
      {!messages.length && !historyBusy && !historyError && !thinking && <p className="studio-chat-empty">Your conversations will appear here. Send a message to get started.</p>}
      {historyBefore && <button type="button" className="btn studio-history-more" onClick={onLoadOlder} disabled={historyBusy}>Load older messages</button>}
    </div>
  </section>;
}

export default function StudioAssistant({ user, focusCommand, onApplied, call = api }) {
  const workspaceId = user?.workspaceEnabled ? user.activeWorkspaceId : undefined;
  // The session is shared and outlives this page, so a request keeps running when the user opens another page.
  const [state, current] = useStudioSession({ userId: user?.id, workspaceId, call, onApplied });
  const session = useRef(current);
  session.current = current;
  const inputRef = useRef(null), fileRef = useRef(null), [dragging, setDragging] = useState(false);
  const { input, messages, review, result, error, busy, busySince, historyBefore, historyBusy, historyError, attachments, saveOffer, saving } = state;
  const setInput = value => session.current?.setInput(value);
  const addFiles = list => { if (list?.length) session.current?.addFiles(list); };
  const reading = attachments.some(item => item.status === 'reading');
  const [hint, setHint] = useState(''), [active, setActive] = useState(0), [tour, setTour] = useState(() => !tourDone());
  const matches = busy ? [] : matchStudioCommands(input, user);
  const coach = busy ? '' : studioInputTip(input, user);
  const canAskKnowledge = studioCommands(user).some(item => item.command === '/ai');
  const menuOpen = matches.length > 0;
  const useText = text => { setInput(text); setHint(''); focusPlaceholder(inputRef.current, text); };
  const choose = item => { if (!item.template) { setInput(''); setHint('Open the help button next to the message box to see every command, example and tip.'); return; } useText(item.template); };
  const dismissTour = () => { setTour(false); try { globalThis.localStorage?.setItem(TOUR_KEY, '1'); } catch { /* The tour can show again. */ } };
  const onKeyDown = event => {
    if (!menuOpen) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length); }
    else if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); choose(matches[Math.min(active, matches.length - 1)]); }
    else if (event.key === 'Escape') { event.preventDefault(); setInput(''); }
  };
  useEffect(() => { if (focusCommand) inputRef.current?.focus(); }, [focusCommand]);
  const submit = event => {
    event.preventDefault();
    const command = expandStudioCommand(input, user);
    if (command) { choose(command.template ? { ...command, template: command.text } : command); return; }
    if (input.trim().startsWith('/') && !/\s/.test(input.trim())) { setHint(`“${input.trim()}” is not a command. Type / to see the list, or describe what you want in your own words.`); return; }
    const missing = unfilledPlaceholder(input);
    if (missing) { setHint(`Replace ${missing} with your details before sending.`); focusPlaceholder(inputRef.current, input); return; }
    if (reading) { setHint('Wait a moment while the attached files are read.'); return; }
    setHint(''); session.current?.submit();
  };
  const conversation = <div className="studio-assistant-output">
    <StudioConversation messages={messages} historyBefore={historyBefore} historyBusy={historyBusy} historyError={historyError} busy={busy} busySince={busySince} onLoadOlder={() => session.current?.loadOlder()} />
    <StudioSaveOffer offer={saveOffer} saving={saving} onSave={target => session.current?.saveAttachments(target)} onDismiss={() => session.current?.dismissSave()} />
    {error && <p className="studio-assistant-error" role="alert">{error}</p>}
    {['applying', 'discarding'].includes(busy) && <StudioThinking busy={busy} since={busySince} />}
    <StudioApproval key={`${user?.id}-${review?.id}`} review={review} busy={busy} error={error} onApprove={() => session.current?.approve()} onDiscard={() => session.current?.discard()} />
    <StudioResult result={result} busy={busy} onCheck={() => session.current?.checkStatus()} />
  </div>;
  return <>
    <form className={`studio-command${dragging ? ' dragging' : ''}${busy === 'planning' ? ' thinking' : ''}`} onSubmit={submit} aria-busy={busy === 'planning'} onDragOver={event => { if ([...(event.dataTransfer?.types || [])].includes('Files')) { event.preventDefault(); setDragging(true); } }} onDragLeave={() => setDragging(false)} onDrop={event => { if (!event.dataTransfer?.files?.length) return; event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}>
      <Icon n="spark" size={24} /><label className="studio-sr-only" htmlFor="studio-command-input">What would you like to do?</label>
      <input id="studio-command-input" ref={inputRef} aria-label="What would you like to do?" value={input} onChange={event => { setInput(event.target.value); setActive(0); if (hint) setHint(''); }} onKeyDown={onKeyDown} maxLength={2000} onPaste={event => { if (event.clipboardData?.files?.length) { event.preventDefault(); addFiles(event.clipboardData.files); } }} placeholder={attachments.length ? 'Ask about the attached files, or ask me to save them' : 'Ask in your words, or type / for commands'} autoComplete="off" role="combobox" aria-expanded={menuOpen} aria-controls="studio-command-menu" aria-autocomplete="list" aria-activedescendant={menuOpen ? `studio-command-${Math.min(active, matches.length - 1)}` : undefined} aria-describedby="studio-command-hint" />
      <StudioHelp user={user} onUse={useText} disabled={!!busy} />
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.html,.htm,.tex,.js,.py,.r,.yaml,.yml,.log,.bib,image/*,.zip,.doc,.pptx,.xlsx" onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
      <button type="button" className="studio-attach" onClick={() => fileRef.current?.click()} disabled={attachments.length >= 5} aria-label="Attach files to this message" title="Attach files: the assistant reads them and can save them to Files or AI knowledge"><Icon n="attachment" size={21} /></button>
      <button type="submit" className={`studio-command-send${busy ? ' busy' : ''}`} disabled={!!busy || reading || !input.trim()} aria-label={busy ? 'Working' : 'Plan changes'} title="Send">{busy ? <span className="studio-spinner light" aria-hidden="true" /> : <Icon n="send" size={20} />}</button>
      {menuOpen && <ul id="studio-command-menu" className="studio-command-menu" role="listbox" aria-label="Commands">{matches.map((item, index) => <li key={item.command} id={`studio-command-${index}`} role="option" aria-selected={index === active} className={index === active ? 'active' : ''} onMouseDown={event => { event.preventDefault(); choose(item); }} onMouseEnter={() => setActive(index)}><Icon n={item.icon} size={16} /><code>{item.command}</code><span>{item.label}</span></li>)}</ul>}
    </form>
    {!!attachments.length && <FileChips files={attachments} onRemove={id => session.current?.removeAttachment(id)} />}
    <p id="studio-command-hint" className={`studio-command-hint${hint ? ' warn' : ''}`} role={hint ? 'alert' : undefined}>{hint || coach || (attachments.length ? 'Ask a question about the files, or say “save these to my AI knowledge” or “keep these in my files”.' : 'Tip: type / for commands, or attach a file and ask about it.')}</p>
    {conversation}
    {tour && <StudioTour onDismiss={dismissTour} />}
    <div className="studio-suggestions"><p>Try something like:</p><div>{STUDIO_SHORTCUTS.map(item => { const command = expandStudioCommand(SHORTCUT_COMMANDS[item.label] || '', user); return command && <button type="button" key={item.label} className="studio-shortcut" disabled={!!busy} onClick={() => useText(command.template)}><Icon n={item.icon} size={18} /><span>{item.label}</span></button>; })}</div></div>
    <div className="studio-insight-prompts"><button type="button" className="btn small" disabled={!!busy} onClick={() => useText('Explain my sales, earnings, views and persona conversations')}>Explain my activity</button><button type="button" className="btn small" disabled={!!busy} onClick={() => useText('Show my paid sales trend for the last 30 days and explain what it means')}>Show sales trend</button>{canAskKnowledge && <button type="button" className="btn small" disabled={!!busy} onClick={() => useText('How much of my AI knowledge is ready, and what should I publish or sync next?')}>Check my AI knowledge</button>}</div>
    <div className="studio-assistant-output">
      <details className="studio-assistant-skills"><summary>What can I manage?</summary><div>{studioCatalog(user).map(item => <Link key={item.entity} to={item.href}><strong>{item.label}</strong><small>{item.modes.join(' · ')}</small></Link>)}</div></details>
    </div>
  </>;
}
