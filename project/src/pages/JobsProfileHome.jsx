import { useEffect, useState } from 'react';
import { Navigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { Field, Loading, Notice } from '../components/Ui.jsx';
import JobsProfileView from '../components/JobsProfileView.jsx';
import JobsProfileAudience from '../components/JobsProfileAudience.jsx';
import ResumeDesigner from '../components/resume/ResumeDesigner.jsx';
import Popover, { PopoverMenu } from '../components/Popover.jsx';
import Icon from '../components/portfolio/Icon.jsx';
import { JOBS_PROFILE_SECTIONS, JOBS_PROFILE_MINDSET, JOBS_PROFILE_AUDIENCES, RESUME_TEMPLATES, isJobsProfile, resumeLayout, visibleJobsProfile } from '../../shared/jobsProfile.js';
import '../styles/jobsProfile.css';

const QUESTIONS = {
  mindset: [['natural', 'Be Natural', 'When do you feel most like yourself? How do you stay authentic at work?'], ['positive', 'Be Positive', 'How do you respond to a setback? Share a real example.'], ['mindset', 'Mindset', 'How do you learn, handle feedback and work with people who disagree with you?']],
  direction: [['development', 'Job, Family Business & Enterprise Development', 'What are you doing now, and how would you like to develop it?']],
  business: [['thoughts', 'Profit Making Business & Understanding', 'What makes a business profitable? Share your thoughts or experience.']],
  interests: [['industry', 'Industry', 'Which industries interest you?'], ['domain', 'Domain', 'Which areas of work would you like to explore?'], ['scope', 'Scope', 'What would you like to learn, build or contribute?']],
  nation: [['idea', 'Idea for Nation Growth', 'Describe your idea and the problem it could solve.'], ['resources', 'Right resources', 'What people, expertise or resources would help?'], ['viability', 'Viability checks', 'What would you need to test before moving forward?']],
  hustles: [['story', 'Side Hustles — Story', 'Tell the story of a side project or business.'], ['notes', 'Notes', 'What are you trying, learning or planning?']],
  inspiration: [['inspiring', 'Who or what inspires you?', 'Share an inspirational story and why it matters to you.'], ['lessons', 'Lessons learned', 'How has that inspiration influenced your actions?'], ['not_inspiring', 'What does not inspire you?', 'Which approaches do not resonate with you, and why?']],
};
const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
const RESUME_TIPS = [
  ['Lead with your strengths', 'Put Education and Projects first if you are still studying, and Experience first once you have worked.'],
  ['Keep blocks short', 'Two or three lines for each project or role reads better than a long paragraph.'],
  ['Only Public details appear', 'Each section has its own visibility. Set it to Public in the Profile tab to show it on your page.'],
  ['Save as PDF', 'Open your Home page and choose Download as PDF to get a printable resume.'],
];
// Keep unsaved drafts across in-app navigation without putting private answers on disk.
const draftCache = new Map();
if (typeof window !== 'undefined') window.addEventListener('persona-signed-out', () => draftCache.clear());
function Input({ label, value, onChange, max = 160, type = 'text', required = false }) {
  return <Field label={label}><input type={type} required={required} maxLength={max} value={value || ''} onChange={event => onChange(event.target.value)} /></Field>;
}
function RepeatingFields({ title, values = [], fields, onChange, hint, limit = 20 }) {
  const patch = (index, key, value) => onChange(values.map((row, at) => at === index ? { ...row, [key]: value } : row));
  return <section className="jobs-profile-repeat"><h3>{title}</h3>{hint && <p className="muted">{hint}</p>}{values.map((row, index) => <fieldset key={index}><legend>{title} entry {index + 1}</legend><div className="jobs-profile-grid">{fields.map(([key, label, max = 160, options]) => options ? <Field key={key} label={label}><select value={row[key] || ''} onChange={event => patch(index, key, event.target.value)}><option value="">Not set</option>{options.map(option => <option key={option}>{option}</option>)}</select></Field> : max > 1000 ? <Field key={key} label={label}><textarea rows={4} maxLength={max} value={row[key] || ''} onChange={event => patch(index, key, event.target.value)} /></Field> : <Input key={key} label={label} type={key === 'link' ? 'url' : 'text'} value={row[key]} max={max} onChange={value => patch(index, key, value)} />)}</div><button className="btn small" type="button" onClick={() => onChange(values.filter((_, at) => at !== index))} aria-label={`Remove ${title} entry ${index + 1}`}>Remove entry</button></fieldset>)}{!values.length && <p className="muted">No entries added yet.</p>}<button className="btn" type="button" disabled={values.length >= limit} onClick={() => onChange([...values, {}])}>Add {title.toLowerCase()} entry</button></section>;
}
function BasicFields({ value, change }) {
  return <><div className="jobs-profile-grid"><Input label="Name" required value={value.name} max={120} onChange={name => change({ name })} /><Input label="Professional headline" value={value.headline} onChange={headline => change({ headline })} /><Input label="Contact email" type="email" value={value.email} onChange={email => change({ email })} /><Input label="Contact phone" type="tel" value={value.phone} max={40} onChange={phone => change({ phone })} /><Input label="Location" value={value.location} onChange={location => change({ location })} /></div><Field label="About you"><textarea rows={4} maxLength={3000} value={value.summary || ''} onChange={event => change({ summary: event.target.value })} /></Field>
    <RepeatingFields title="Education & Academics" values={value.education} fields={[['qualification', 'Qualification'], ['institution', 'Institution'], ['year', 'Year', 40], ['score', 'Grade or score', 80]]} onChange={education => change({ education })} />
    <RepeatingFields title="Skills" hint="Add one skill per entry, such as Python, Public speaking or Excel." limit={40} values={value.skills} fields={[['name', 'Skill', 80], ['level', 'Level', 40, SKILL_LEVELS]]} onChange={skills => change({ skills })} />
    <RepeatingFields title="Projects" hint="College, personal or team projects. Add a link to the code, demo or report if you have one." values={value.projects} fields={[['title', 'Project name'], ['role', 'Your role'], ['year', 'Year', 40], ['link', 'Link (https://…)', 300], ['description', 'What you built and learned', 3000]]} onChange={projects => change({ projects })} />
    <RepeatingFields title="Certificates" values={value.certificates} fields={[['title', 'Certificate'], ['issuer', 'Issuer'], ['year', 'Year', 40]]} onChange={certificates => change({ certificates })} />
    <RepeatingFields title="Languages Known" values={value.languages} fields={[['name', 'Language', 80], ['proficiency', 'Proficiency', 80]]} onChange={languages => change({ languages })} />
  </>;
}
function ExperienceFields({ value, change }) {
  const fields = [['employer', 'Employer or business'], ['role', 'Role'], ['from', 'From', 40]];
  return <><RepeatingFields title="Current experience" values={value.current} fields={[...fields, ['description', 'Responsibilities & achievements', 3000]]} onChange={current => change({ current })} /><RepeatingFields title="Previous experience" values={value.previous} fields={[...fields, ['to', 'To', 40], ['description', 'Responsibilities & achievements', 3000]]} onChange={previous => change({ previous })} /></>;
}
export default function JobsProfileHome() {
  const { user } = useAuth(), { workspace } = useOutletContext();
  const scopedUser = { ...user, workspaceType: workspace?.workspace?.type ?? user?.profileType };
  if (!isJobsProfile(scopedUser)) return <Navigate to="/admin/profile" replace />;
  const scope = workspace?.workspace?.id || user.id;
  return <JobsHomeEditor key={`${user.id}:${scope}`} user={user} slug={workspace?.workspace?.slug || user.slug} scope={scope} />;
}
function JobsHomeEditor({ user, slug, scope }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const cacheKey = `${user.id}:${scope}`;
  const [drafts, setDraftState] = useState(() => draftCache.get(cacheKey) || {});
  const setDrafts = value => setDraftState(previous => { const next = typeof value === 'function' ? value(previous) : value; if (Object.keys(next).length) draftCache.set(cacheKey, next); else draftCache.delete(cacheKey); return next; });
  const tab = ['page', 'resume'].includes(params.get('tab')) ? params.get('tab') : 'profile';
  const enabled = data?.enabledSections || [];
  const requestedGroup = params.get('section') === 'knowledge' ? 'mindset' : params.get('section');
  const group = ['basics', 'experience', 'knowledgebase', 'mindset'].includes(requestedGroup) ? requestedGroup : 'basics';
  const mindsetSections = JOBS_PROFILE_MINDSET.filter(key => enabled.includes(key));
  const requested = group === 'mindset' ? params.get('topic') : group;
  const section = group === 'mindset' ? mindsetSections.includes(requested) ? requested : mindsetSections[0] : requested;
  const key = tab === 'profile' ? section : 'home';
  const reload = async () => { setError(''); try { setData(await api('jobsProfile.get')); } catch (failure) { setError(failure.message); } };
  useEffect(() => { let active = true; api('jobsProfile.get').then(result => { if (active) setData(result); }, failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [scope, JSON.stringify(user.jobsProfilePermissions)]);
  useEffect(() => {
    const warn = event => { if (Object.keys(drafts).length) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [drafts]);
  if (!data) return <><Loading error={error} label="Opening your Jobs Profile…" />{error && <button className="btn" onClick={reload}>Retry</button>}</>;
  const current = drafts[key] || (key === 'home' ? { value: data.home, published: data.published } : data.sections[key] || { audience: 'private', value: key === 'basics' ? { name: user.name || '' } : {} });
  const update = patch => setDrafts(previous => ({ ...previous, [key]: { ...current, ...patch } }));
  const change = patch => update({ value: { ...current.value, ...patch } });
  const navigate = next => { setParams(next); setError(''); setNotice(''); };
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await api('jobsProfile.save', { section: key, version: data.version, ...current });
      setData(result); setDrafts(previous => { const next = { ...previous }; delete next[key]; return next; });
      setNotice(key === 'home' ? tab === 'resume' ? 'Resume template saved.' : 'Home page settings saved.' : `${JOBS_PROFILE_SECTIONS[key]} saved.`);
      window.dispatchEvent(new Event('studio-changed'));
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const previewDocument = { ...data, home: drafts.home?.value || data.home };
  const pageUrl = `${window.location.origin}/p/${slug}`;
  return <div className="jobs-home-editor">
    <div className="head"><div><h1>HOME</h1><p className="muted">Your student profile, resume and public Home page.</p></div><div className="row jobs-home-actions"><ResumeHelp />{data.published ? <Popover label="Share" icon="globe" align="end" ariaLabel="Share your Home page">{({ close }) => <PopoverMenu>
      <a role="menuitem" href={pageUrl} target="_blank" rel="noreferrer" onClick={close}>View Home page</a>
      <button type="button" role="menuitem" onClick={() => { navigator.clipboard?.writeText(pageUrl).then(() => setNotice('Home page link copied.'), () => setError('The link could not be copied. Copy it from the address bar instead.')); close(); }}>Copy link</button>
      <a role="menuitem" href={pageUrl} target="_blank" rel="noreferrer" onClick={close}>Open to download as PDF</a>
    </PopoverMenu>}</Popover> : <button className="btn" type="button" disabled={busy} onClick={() => navigate({ tab: 'page' })}>Publish Home page</button>}</div></div>
    <ProfileProgress document={data} enabled={enabled} drafts={drafts} disabled={busy} onGo={navigate} />
    <nav className="jobs-profile-tabs" aria-label="HOME pages">{[['profile', 'Profile', { tab: 'profile', section: group }], ['resume', 'Resume templates', { tab: 'resume' }], ['page', 'Public page editor', { tab: 'page' }]].map(([id, label, next]) => <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} disabled={busy} onClick={() => navigate(next)}>{label}</button>)}</nav>
    {tab === 'profile' && <>
      <nav className="jobs-profile-tabs is-secondary" aria-label="Profile sections">
        {[['basics', 'Basic Details'], ['experience', 'Working Experience — Current & Previous'], ['knowledgebase', 'Knowledgebase'], ['mindset', 'Be Natural, Be Positive & Mindset']].filter(([id]) => id === 'mindset' ? mindsetSections.length : enabled.includes(id)).map(([id, label]) => <button key={id} disabled={busy} className={group === id ? 'active' : ''} aria-current={group === id ? 'page' : undefined} onClick={() => navigate({ tab: 'profile', section: id })}>{label}</button>)}
      </nav>
      {group === 'mindset' && mindsetSections.length > 0 && <nav className="jobs-profile-tabs is-tertiary" aria-label="Mindset topics">{mindsetSections.map(id => <button key={id} disabled={busy} className={section === id ? 'active' : ''} aria-current={section === id ? 'page' : undefined} onClick={() => navigate({ tab: 'profile', section: 'mindset', topic: id })}>{id === 'mindset' ? 'Mindset' : JOBS_PROFILE_SECTIONS[id]}</button>)}</nav>}
    </>}
    <Notice kind="success">{notice}</Notice><Notice kind="error">{error}</Notice>
    {error && <button className="btn" disabled={busy} onClick={reload}>Reload saved profile (keep drafts)</button>}
    {tab === 'profile' && !enabled.includes(key) ? <Notice>This section is hidden by your role permissions. Superadmin can change section access in Master.</Notice> : <form className="card jobs-profile-editor" onSubmit={save}>
      <fieldset className="admin-form-body" disabled={busy}><h2>{key === 'home' ? tab === 'resume' ? 'Resume templates' : 'Home page editor' : JOBS_PROFILE_SECTIONS[key]}</h2>
        {key !== 'home' && <><JobsProfileAudience value={current.audience} section={key} onChange={audience => update({ audience })} /><p className="muted">Private sections are visible to you and authorised Superadmin reviewers. Applied jobs only sections are shared with the administrator of a job when you choose to include your Jobs Profile with your application. Change to Private to stop future access.</p></>}
        {key === 'basics' ? <BasicFields value={current.value} change={change} /> : key === 'experience' ? <ExperienceFields value={current.value} change={change} /> : key === 'knowledgebase' ? <>
          <Field label="Knowledgebase"><textarea rows={7} maxLength={6000} value={current.value.knowledge || ''} onChange={event => change({ knowledge: event.target.value })} /></Field>
          <label className="jobs-profile-publish"><input type="checkbox" checked={current.value.apply_wishlist === true} onChange={event => change({ apply_wishlist: event.target.checked })} />Apply for the wishlist</label>
        </> : tab === 'resume' ? <>
          {!current.published && <Notice>Your Home page is not published yet. Choose and arrange a template here, then publish it in the Public page editor.</Notice>}
          <ResumeDesigner value={current.value} change={change} document={data} enabled={enabled} disabled={busy} onOpenSection={target => navigate({ tab: 'profile', ...target })} />
        </> : key === 'home' ? <>
          <Input label="Home page title" value={current.value.title} onChange={title => change({ title })} />
          <Field label="Home page introduction"><textarea rows={5} maxLength={3000} value={current.value.introduction || ''} onChange={event => change({ introduction: event.target.value })} /></Field>
          <Input label="Profile photo URL (HTTPS)" type="url" max={1000} value={current.value.photo} onChange={photo => change({ photo })} />
          <div className="jobs-profile-grid"><Field label="Home page theme"><select value={current.value.theme || 'light'} onChange={event => change({ theme: event.target.value })}><option value="light">Light</option><option value="dark">Dark</option></select></Field><Input label="Accent colour" type="color" value={current.value.accent || '#166534'} onChange={accent => change({ accent })} /></div>
          <label className="jobs-profile-publish"><input type="checkbox" checked={current.published} onChange={event => update({ published: event.target.checked })} />Publish Home page</label><p className="muted">The title, introduction and photo appear publicly when published. Only profile sections set to Public appear below them. Private and Applied jobs only sections stay off this page.</p>
        </> : <>{key === 'direction' && <Field label="What are you mostly into?"><select value={current.value.focus || ''} onChange={event => change({ focus: event.target.value })}><option value="">Choose your direction</option>{['Job', 'Family Business', 'Enterprise Development'].map(focus => <option key={focus}>{focus}</option>)}</select></Field>}{key === 'nation' && <p className="muted">Your idea stays off the public page. Use these notes to describe the resources and viability checks you would need.</p>}{(QUESTIONS[key] || []).map(([field, label, prompt]) => <Field key={field} label={label}><span className="jobs-profile-prompt">{prompt}</span><textarea rows={5} maxLength={6000} value={current.value[field] || ''} onChange={event => change({ [field]: event.target.value })} /></Field>)}</>}
        <div className="row"><button className="btn primary" type="submit" disabled={key !== 'home' && !Object.hasOwn(JOBS_PROFILE_AUDIENCES, current.audience)}>{busy ? 'Saving…' : key === 'home' ? tab === 'resume' ? 'Save template' : 'Save Home page' : 'Save section'}</button>{drafts[key] && <button className="btn" type="button" onClick={() => setDrafts(previous => { const next = { ...previous }; delete next[key]; return next; })}>Discard section changes</button>}</div>
      </fieldset>
    </form>}
    {tab !== 'profile' && <section className="jobs-home-preview"><h2>{tab === 'resume' ? `Preview: ${RESUME_TEMPLATES[resumeLayout(previewDocument.home).template].label} template` : 'Public Home page preview'}</h2><JobsProfileView data={visibleJobsProfile(previewDocument, 'public', enabled)} preview embedded /></section>}
    <p className="muted jobs-profile-saved">{Object.keys(drafts).length ? 'Unsaved changes are kept while you switch between these sections.' : 'All displayed changes are saved.'}</p>
  </div>;
}

function ResumeHelp() {
  return <Popover className="studio-help" buttonClass="studio-help-button" icon="book" ariaLabel="Resume tips" title="Resume tips" align="end" caret={false}>
    <div className="studio-help-body"><h3>Resume tips</h3><ul className="studio-help-tips">{RESUME_TIPS.map(([title, text]) => <li key={title}><strong>{title}</strong><span>{text}</span></li>)}</ul></div>
  </Popover>;
}
const filledRows = rows => (rows || []).some(row => Object.values(row || {}).some(Boolean));
/** A short checklist of what makes a strong student Home page, with links to the place to fix each gap. */
function ProfileProgress({ document, enabled, drafts, disabled, onGo }) {
  const sections = document.sections || {}, basics = sections.basics?.value || {}, experience = sections.experience?.value || {}, home = document.home || {};
  const steps = [
    ['Name & headline', !!(basics.name && basics.headline), { tab: 'profile', section: 'basics' }, 'basics'],
    ['About you', !!basics.summary, { tab: 'profile', section: 'basics' }, 'basics'],
    ['Education', filledRows(basics.education), { tab: 'profile', section: 'basics' }, 'basics'],
    ['Skills', filledRows(basics.skills), { tab: 'profile', section: 'basics' }, 'basics'],
    ['Projects', filledRows(basics.projects), { tab: 'profile', section: 'basics' }, 'basics'],
    ['Experience', filledRows(experience.current) || filledRows(experience.previous), { tab: 'profile', section: 'experience' }, 'experience'],
    ['Photo', !!home.photo, { tab: 'page' }],
    ['Resume template', resumeLayout(home).template !== 'standard', { tab: 'resume' }],
    ['Published', document.published === true, { tab: 'page' }],
  ].filter(([, , , section]) => !section || enabled.includes(section));
  const done = steps.filter(([, ok]) => ok).length, percent = Math.round(done / steps.length * 100);
  return <section className="card jobs-progress" aria-labelledby="jobs-progress-title">
    <div className="jobs-progress-meter" style={{ '--p': percent }} role="img" aria-label={`Profile ${percent}% complete`}><span>{percent}%</span></div>
    <div className="jobs-progress-body"><h2 id="jobs-progress-title">{percent === 100 ? 'Your profile is ready to share' : 'Make your profile stand out'}</h2><p className="muted">{done} of {steps.length} done{Object.keys(drafts).length ? ' · you have unsaved changes' : ''}. Saved details only.</p>
      <ul className="jobs-progress-steps">{steps.map(([label, ok, next]) => <li key={label}><button type="button" disabled={disabled} className={ok ? 'is-done' : ''} onClick={() => onGo(next)}>{ok ? <Icon n="check" size={14} /> : <span className="dot" aria-hidden="true" />}{label}<span className="sr-only">{ok ? ' (done)' : ' (to do)'}</span></button></li>)}</ul>
    </div>
  </section>;
}
