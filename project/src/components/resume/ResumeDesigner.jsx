import { useState } from 'react';
import { RESUME_BLOCKS, RESUME_TEMPLATES, resumeLayout, visibleJobsProfile } from '../../../shared/jobsProfile.js';
import { resumeBlockContent } from './ResumeTemplate.jsx';
import Icon from '../portfolio/Icon.jsx';
import '../../styles/resume.css';

const MINDSET_GROUP = ['mindset', 'direction', 'business', 'interests', 'nation', 'hustles', 'inspiration'];
/** Where a student edits the details behind a block. */
export const blockSection = name => { const section = RESUME_BLOCKS[name].sections[0]; return MINDSET_GROUP.includes(section) ? { section: 'mindset', topic: section } : { section }; };

function Thumbnail({ template, accent }) {
  return <span className={`resume-thumb resume-thumb-${template}`} style={{ '--resume-accent': accent }} aria-hidden="true">
    <span className="t-head"><i className="t-photo" /><span><b /><em /></span></span>
    <span className="t-body"><span className="t-side"><i /><i /><i /></span><span className="t-main"><i /><i /><i /><i /><i /></span></span>
  </span>;
}

/** Template picker and section arranger for the Jobs Profile Home page. */
export default function ResumeDesigner({ value, change, document, enabled, onOpenSection, disabled = false }) {
  const layout = resumeLayout(value), [dragging, setDragging] = useState(null), [announce, setAnnounce] = useState('');
  const sidebar = RESUME_TEMPLATES[layout.template].sidebar;
  const publicSections = visibleJobsProfile(document, 'public', enabled).sections;
  const setLayout = patch => change({ layout: { order: layout.order, hidden: layout.hidden, side: layout.side, ...patch } });
  const move = (from, to) => {
    if (to < 0 || to >= layout.order.length || from === to) return;
    const order = [...layout.order]; const [name] = order.splice(from, 1); order.splice(to, 0, name);
    setLayout({ order }); setAnnounce(`${RESUME_BLOCKS[name].label} moved to position ${to + 1} of ${order.length}.`);
  };
  const toggle = (list, name, on) => on ? [...new Set([...layout[list], name])] : layout[list].filter(key => key !== name);
  const status = name => {
    if (!RESUME_BLOCKS[name].sections.some(section => enabled.includes(section))) return ['off', 'Not available'];
    if (resumeBlockContent(name, publicSections)) return ['live', 'On your page'];
    if (resumeBlockContent(name, document.sections)) return ['private', 'Not public yet'];
    return ['empty', 'No details yet'];
  };
  return <div className="resume-designer">
    <section aria-labelledby="resume-pick-title">
      <h3 id="resume-pick-title">1. Choose a template</h3>
      <div className="resume-template-grid" role="radiogroup" aria-label="Resume template">
        {Object.entries(RESUME_TEMPLATES).map(([key, template]) => <button type="button" role="radio" aria-checked={layout.template === key} key={key} disabled={disabled} className={`resume-template-card${layout.template === key ? ' active' : ''}`} onClick={() => change({ template: key, layout: value.layout ? { ...value.layout, side: undefined } : undefined })}>
          <Thumbnail template={key} accent={value.accent || '#166534'} />
          <strong>{template.label}{layout.template === key && <Icon n="check" size={15} />}</strong><span>{template.description}</span>
        </button>)}
      </div>
      <div className="resume-style-row">
        <label className="f">Accent colour<input type="color" value={value.accent || '#166534'} disabled={disabled} onChange={event => change({ accent: event.target.value })} /></label>
        <label className="f">Page style<select value={value.theme || 'light'} disabled={disabled} onChange={event => change({ theme: event.target.value })}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
    </section>
    <section aria-labelledby="resume-arrange-title">
      <div className="resume-arrange-head"><h3 id="resume-arrange-title">2. Arrange your details</h3><button type="button" className="btn small" disabled={disabled || !value.layout} onClick={() => change({ layout: undefined })}>Reset order</button></div>
      <p className="muted">{layout.template === 'standard' ? 'The Standard page shows every public section in a fixed order. Pick another template to arrange your resume.' : `Drag a row, or use the arrows, to change the order. Untick Show to leave a block off your page.${sidebar ? ' Choose Sidebar to place a block in the narrow column.' : ''}`}</p>
      {layout.template !== 'standard' && <ol className="resume-arrange-list">
        {layout.order.map((name, index) => { const [kind, label] = status(name), shown = !layout.hidden.includes(name); const target = blockSection(name); return <li key={name} className={`${shown ? '' : 'is-hidden'}${dragging === index ? ' is-dragging' : ''}`} draggable={!disabled} onDragStart={event => { setDragging(index); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDragging(null)} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }} onDrop={event => { event.preventDefault(); if (dragging != null) move(dragging, index); setDragging(null); }}>
          <span className="resume-drag" aria-hidden="true">⋮⋮</span>
          <span className="resume-arrange-name"><strong>{RESUME_BLOCKS[name].label}</strong><span className={`resume-status is-${kind}`}>{label}</span>{(kind === 'empty' || kind === 'private') && <button type="button" className="btn link" disabled={disabled} onClick={() => onOpenSection(target)}>{kind === 'empty' ? 'Add details' : 'Change visibility'}</button>}</span>
          {sidebar && <label className="resume-place"><span className="sr-only">Place {RESUME_BLOCKS[name].label} in</span><select value={layout.side.includes(name) ? 'side' : 'main'} disabled={disabled || !shown} onChange={event => setLayout({ side: toggle('side', name, event.target.value === 'side') })}><option value="main">Main column</option><option value="side">Sidebar</option></select></label>}
          <label className="resume-show"><input type="checkbox" checked={shown} disabled={disabled} onChange={event => setLayout({ hidden: toggle('hidden', name, !event.target.checked) })} />Show</label>
          <span className="resume-move"><button type="button" disabled={disabled || index === 0} aria-label={`Move ${RESUME_BLOCKS[name].label} up`} onClick={() => move(index, index - 1)}>↑</button><button type="button" disabled={disabled || index === layout.order.length - 1} aria-label={`Move ${RESUME_BLOCKS[name].label} down`} onClick={() => move(index, index + 1)}>↓</button></span>
        </li>; })}
      </ol>}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </section>
  </div>;
}
