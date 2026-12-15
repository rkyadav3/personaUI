import { useState } from 'react';
import { studioCommands, studioGuide, studioTips } from '../../shared/studioGuide.js';
import Popover from './Popover.jsx';
import '../styles/popover.css';

/** One small "?" button that holds the assistant's slash commands, example requests and tips. */
export default function StudioHelp({ user, onUse, disabled = false, align = 'end' }) {
  const groups = studioGuide(user), [area, setArea] = useState(groups[0]?.id), [view, setView] = useState('commands');
  const group = groups.find(item => item.id === area) || groups[0];
  const views = [['commands', 'Commands'], ['examples', 'Examples'], ['tips', 'Tips']];
  return <Popover className="studio-help" buttonClass="studio-help-button" icon="book" ariaLabel="Help: commands, examples and tips" title="Help: commands, examples and tips" align={align} caret={false}>
    {({ close }) => { const use = text => { close(); onUse(text); }; return <div className="studio-help-body">
      <div className="studio-help-views" role="tablist" aria-label="Help">{views.map(([id, label]) => <button type="button" role="tab" key={id} aria-selected={view === id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>{label}</button>)}</div>
      {view === 'commands' && <><p className="studio-help-note">Type <kbd>/</kbd> in the box, or pick one.</p><div className="studio-help-list">{studioCommands(user).filter(item => item.template).map(item => <button type="button" key={item.command} disabled={disabled} onClick={() => use(item.template)}><code>{item.command}</code><span>{item.label}</span></button>)}</div></>}
      {view === 'examples' && group && <><div className="studio-help-areas">{groups.map(item => <button type="button" key={item.id} aria-pressed={item.id === group.id} className={item.id === group.id ? 'active' : ''} onClick={() => setArea(item.id)}>{item.label}</button>)}</div><div className="studio-help-list">{group.examples.map(example => <button type="button" key={example} disabled={disabled} onClick={() => use(example)}><span>{example}</span></button>)}</div></>}
      {view === 'tips' && <ul className="studio-help-tips">{studioTips(user).map(tip => <li key={tip.title}><strong>{tip.title}</strong><span>{tip.text}</span></li>)}</ul>}
    </div>; }}
  </Popover>;
}
