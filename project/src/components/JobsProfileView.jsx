import { JOBS_PROFILE_SECTIONS, resumeLayout } from '../../shared/jobsProfile.js';
import ResumeTemplate, { ANSWER_LABELS } from './resume/ResumeTemplate.jsx';
import '../styles/jobsProfile.css';
const LABELS = { ...ANSWER_LABELS, story: 'Story' };
function Entries({ items, titleKey, subtitleKeys }) {
  return items?.length ? <div className="jobs-profile-entries">{items.map((item, index) => <article key={index}><h3>{item[titleKey]}</h3><p>{subtitleKeys.map(key => item[key]).filter(Boolean).join(' · ')}</p>{item.description && <p className="jobs-profile-prose">{item.description}</p>}</article>)}</div> : null;
}
export default function JobsProfileView({ data, preview = false, embedded = false }) {
  const home = data.home || {}, basics = data.sections?.basics?.value;
  const Container = embedded ? 'div' : 'main';
  if (resumeLayout(home).template !== 'standard') return <div className={`jobs-profile-view is-resume${home.theme === 'dark' ? ' is-dark' : ''}${embedded ? ' is-embedded' : ''}`}>
    <Container className="jobs-resume-page">
      {preview && <p role="status" className="jobs-resume-status">Home page preview — only Public sections appear here.</p>}
      {!embedded && <div className="jobs-resume-toolbar"><button type="button" className="jobs-resume-print" onClick={() => window.print()}>Download as PDF</button></div>}
      <ResumeTemplate data={data} />
    </Container>
  </div>;
  return <div className={`jobs-profile-view${home.theme === 'dark' ? ' is-dark' : ''}${embedded ? ' is-embedded' : ''}`} style={{ '--jobs-accent': home.accent || '#166534' }}>
    <Container className="jobs-profile-document">
      {preview && <p role="status">Home page preview — only Public sections appear here.</p>}
      <header className="jobs-profile-identity">{home.photo && <img src={home.photo} alt="" referrerPolicy="no-referrer" />}<div><h1>{home.title || basics?.name || 'Jobs Profile'}</h1>{basics?.headline && <p className="jobs-profile-headline">{basics.headline}</p>}{home.introduction && <p className="jobs-profile-prose">{home.introduction}</p>}</div></header>
      {Object.entries(JOBS_PROFILE_SECTIONS).map(([key, title]) => {
        const section = data.sections?.[key];
        if (!section) return null;
        const value = section.value || {};
        return <section className="jobs-profile-section" key={key}><h2>{title}</h2>{key === 'basics' ? <>
          {value.name && <p><strong>{value.name}</strong></p>}{value.summary && <p className="jobs-profile-prose">{value.summary}</p>}
          <dl className="jobs-profile-facts">{['email', 'phone', 'location'].filter(field => value[field]).map(field => <div key={field}><dt>{field === 'email' ? 'Email' : field === 'phone' ? 'Phone' : 'Location'}</dt><dd>{value[field]}</dd></div>)}</dl>
          {!!value.education?.length && <><h3>Education & Academics</h3><Entries items={value.education} titleKey="qualification" subtitleKeys={['institution', 'year']} /></>}
          {!!value.skills?.length && <><h3>Skills</h3><p>{value.skills.map(skill => [skill.name, skill.level].filter(Boolean).join(' — ')).join(', ')}</p></>}
          {!!value.projects?.length && <><h3>Projects</h3><Entries items={value.projects} titleKey="title" subtitleKeys={['role', 'year', 'link']} /></>}
          {!!value.certificates?.length && <><h3>Certificates</h3><Entries items={value.certificates} titleKey="title" subtitleKeys={['issuer', 'year']} /></>}
          {!!value.languages?.length && <><h3>Languages Known</h3><p>{value.languages.map(language => [language.name, language.proficiency].filter(Boolean).join(' — ')).join(', ')}</p></>}
        </> : key === 'knowledgebase' ? <>{value.knowledge && <p className="jobs-profile-prose">{value.knowledge}</p>}{value.apply_wishlist === true && <p>Apply for the wishlist: selected</p>}</> : key === 'experience' ? <>
          {!!value.current?.length && <><h3>Current</h3><Entries items={value.current} titleKey="role" subtitleKeys={['employer', 'from']} /></>}
          {!!value.previous?.length && <><h3>Previous</h3><Entries items={value.previous} titleKey="role" subtitleKeys={['employer', 'from', 'to']} /></>}
        </> : <dl className="jobs-profile-answers">{Object.entries(value).filter(([, answer]) => answer).map(([field, answer]) => <div key={field}><dt>{LABELS[field] || field}</dt><dd className="jobs-profile-prose">{answer}</dd></div>)}</dl>}</section>;
      })}
      {!Object.keys(data.sections || {}).length && <p>No profile sections are shared in this view.</p>}
    </Container>
  </div>;
}
