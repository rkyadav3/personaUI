import { RESUME_BLOCKS, RESUME_TEMPLATES, resumeLayout } from '../../../shared/jobsProfile.js';
import '../../styles/resume.css';

export const ANSWER_LABELS = { natural: 'Being natural', positive: 'Staying positive', mindset: 'Mindset', focus: 'Primary direction', development: 'Development', thoughts: 'Business thoughts', industry: 'Industry', domain: 'Domain', scope: 'Scope', idea: 'Idea', resources: 'Resources needed', viability: 'Viability', story: 'Side hustle story', notes: 'Notes', inspiring: 'Who or what inspires me', lessons: 'Lessons learned', not_inspiring: 'What does not inspire me' };
const filled = items => (items || []).filter(item => Object.values(item || {}).some(Boolean));
const answers = (sections, keys) => keys.flatMap(key => Object.entries(sections?.[key]?.value || {}).filter(([field, answer]) => typeof answer === 'string' && answer.trim()).map(([field, answer]) => ({ field, answer })));

/** The content a resume block would show from these (already visibility-filtered) sections, or null when empty. */
export function resumeBlockContent(key, sections = {}) {
  const basics = sections.basics?.value || {};
  switch (key) {
    case 'about': return basics.summary?.trim() ? basics.summary : null;
    case 'education': case 'skills': case 'projects': case 'certificates': case 'languages': { const items = filled(basics[key]); return items.length ? items : null; }
    case 'experience': { const value = sections.experience?.value || {}; const items = [...filled(value.current).map(item => ({ ...item, to: 'Present' })), ...filled(value.previous)]; return items.length ? items : null; }
    case 'knowledge': return sections.knowledgebase?.value?.knowledge?.trim() ? sections.knowledgebase.value.knowledge : null;
    case 'interests': { const items = answers(sections, ['interests', 'direction']); return items.length ? items : null; }
    case 'stories': { const items = answers(sections, ['mindset', 'business', 'hustles', 'inspiration']); return items.length ? items : null; }
    default: return null;
  }
}
const range = item => [item.from, item.to].filter(Boolean).join(' – ');
const safeLink = link => { try { const url = new URL(link); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; } catch { return null; } };
function Entry({ title, meta, aside, children }) {
  return <article className="resume-entry"><div className="resume-entry-head"><h3>{title}</h3>{aside && <span className="resume-entry-date">{aside}</span>}</div>{meta && <p className="resume-entry-meta">{meta}</p>}{children}</article>;
}
function BlockBody({ name, content }) {
  if (name === 'about' || name === 'knowledge') return <p className="resume-prose">{content}</p>;
  if (name === 'skills') return <ul className="resume-skills">{content.map((skill, index) => <li key={index}><span>{skill.name}</span>{skill.level && <small>{skill.level}</small>}</li>)}</ul>;
  if (name === 'languages') return <ul className="resume-list">{content.map((language, index) => <li key={index}><strong>{language.name}</strong>{language.proficiency && <span> — {language.proficiency}</span>}</li>)}</ul>;
  if (name === 'education') return content.map((item, index) => <Entry key={index} title={item.qualification || item.institution} meta={[item.qualification && item.institution, item.score].filter(Boolean).join(' · ')} aside={item.year} />);
  if (name === 'certificates') return content.map((item, index) => <Entry key={index} title={item.title} meta={item.issuer} aside={item.year} />);
  if (name === 'experience') return content.map((item, index) => <Entry key={index} title={item.role || item.employer} meta={item.role ? item.employer : ''} aside={range(item)}>{item.description && <p className="resume-prose">{item.description}</p>}</Entry>);
  if (name === 'projects') return content.map((item, index) => { const href = item.link && safeLink(item.link); return <Entry key={index} title={item.title} meta={[item.role, href && <a key="link" href={href} target="_blank" rel="noreferrer noopener">{new URL(href).host}</a>].filter(Boolean).reduce((all, part, at) => at ? [...all, ' · ', part] : [part], [])} aside={item.year}>{item.description && <p className="resume-prose">{item.description}</p>}</Entry>; });
  return <dl className="resume-answers">{content.map(({ field, answer }, index) => <div key={index}><dt>{ANSWER_LABELS[field] || field}</dt><dd className="resume-prose">{answer}</dd></div>)}</dl>;
}
function Block({ name, sections }) {
  const content = resumeBlockContent(name, sections);
  if (!content) return null;
  return <section className={`resume-block resume-block-${name}`} aria-labelledby={`resume-${name}`}><h2 id={`resume-${name}`}>{RESUME_BLOCKS[name].label}</h2><div className="resume-block-body"><BlockBody name={name} content={content} /></div></section>;
}
function Contact({ basics }) {
  const items = [basics.email && ['Email', <a href={`mailto:${basics.email}`}>{basics.email}</a>], basics.phone && ['Phone', <a href={`tel:${basics.phone.replace(/[^+\d]/g, '')}`}>{basics.phone}</a>], basics.location && ['Location', basics.location]].filter(Boolean);
  return items.length ? <ul className="resume-contact" aria-label="Contact details">{items.map(([label, value]) => <li key={label}><span className="resume-contact-label">{label}</span><span>{value}</span></li>)}</ul> : null;
}

/** A resume-style rendering of a Jobs Profile. data must already be filtered to the viewer's audience. */
export default function ResumeTemplate({ data }) {
  const home = data.home || {}, sections = data.sections || {}, basics = sections.basics?.value || {};
  const { template, order, hidden, side } = resumeLayout(home);
  const visible = order.filter(name => !hidden.includes(name));
  const sidebar = RESUME_TEMPLATES[template].sidebar;
  const main = visible.filter(name => !side.includes(name)), aside = visible.filter(name => side.includes(name));
  const name = home.title || basics.name || 'Jobs Profile';
  const header = <header className="resume-header">
    {home.photo && <img className="resume-photo" src={home.photo} alt="" referrerPolicy="no-referrer" />}
    <div className="resume-heading"><h1>{name}</h1>{basics.headline && <p className="resume-headline">{basics.headline}</p>}{home.introduction && <p className="resume-intro">{home.introduction}</p>}</div>
    {!sidebar && <Contact basics={basics} />}
  </header>;
  return <article className={`resume resume-${template}${home.theme === 'dark' ? ' is-dark' : ''}`} style={{ '--resume-accent': home.accent || '#166534' }}>
    {header}
    {sidebar ? <div className="resume-columns">
      <aside className="resume-side"><Contact basics={basics} />{aside.map(block => <Block key={block} name={block} sections={sections} />)}</aside>
      <div className="resume-main">{main.map(block => <Block key={block} name={block} sections={sections} />)}</div>
    </div> : <div className="resume-main">{visible.map(block => <Block key={block} name={block} sections={sections} />)}</div>}
    {!visible.some(block => resumeBlockContent(block, sections)) && <p className="resume-empty">No resume sections are shared in this view yet.</p>}
  </article>;
}
