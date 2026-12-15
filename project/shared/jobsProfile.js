export const JOBS_PROFILE_TYPE = 'jobs';
export const JOBS_PROFILE_SECTIONS = {
  basics: 'Basic Details',
  experience: 'Working Experience',
  knowledgebase: 'Knowledgebase',
  mindset: 'Be Natural, Be Positive & Mindset',
  direction: 'Job, Family Business & Enterprise Development',
  business: 'Profit Making Business & Understanding',
  interests: 'Future Interest — Industry, Domain & Scope',
  nation: 'Ideas for Nation Growth',
  hustles: 'Side Hustles — Stories & Notes',
  inspiration: 'Inspirational Stories',
};
export const JOBS_PROFILE_MINDSET = ['mindset', 'direction', 'business', 'interests', 'nation', 'hustles', 'inspiration'];
export const JOBS_PROFILE_AUDIENCES = { private: 'Private', public: 'Public', applied_jobs: 'Applied jobs only' };
export const isJobsProfile = user => (user?.workspaceType ?? user?.profileType) === JOBS_PROFILE_TYPE || user?.jobSeeker === true || user?.permissions?.includes('job_seeker') === true;
export function isJobsProfileAccount(account, definitions = []) {
  if (isJobsProfile(account) || account?.profile_type === JOBS_PROFILE_TYPE || account?.job_seeker === true) return true;
  const tags = account?.tags?.length ? account.tags : ['standard'];
  return tags.some(key => definitions.find(tag => tag.key === key)?.permissions?.includes('job_seeker'));
}
export function normalizeJobsProfilePermissions(value) {
  if (!Array.isArray(value) || value.some(key => !Object.hasOwn(JOBS_PROFILE_SECTIONS, key))) throw new Error('Choose valid Jobs Profile sections.');
  return Object.keys(JOBS_PROFILE_SECTIONS).filter(key => value.includes(key));
}
export function resolveJobsProfilePermissions(tags, definitions) {
  const keys = tags?.length ? tags : ['standard'];
  return Object.keys(JOBS_PROFILE_SECTIONS).filter(section => keys.every(key => definitions.find(tag => tag.key === key)?.jobs_profile_permissions?.includes(section)));
}
const text = (value, max = 300) => {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) throw new Error(`Enter text up to ${max} characters.`);
  return value.replace(/\r/g, '').trim();
};
const rows = (value, fields, limit = 20) => {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > limit) throw new Error(`Add up to ${limit} entries.`);
  return value.map(row => Object.fromEntries(Object.entries(fields).map(([key, max]) => [key, text(row?.[key], max)])));
};
const projectRows = value => rows(value, { title: 160, role: 160, year: 40, link: 300, description: 3000 }).map(project => {
  if (project.link) { let url; try { url = new URL(project.link); } catch { throw new Error('Use a full project link starting with https://'); } if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Use a full project link starting with https://'); }
  return project;
});
export function normalizeJobsProfileSection(key, input = {}) {
  if (!Object.hasOwn(JOBS_PROFILE_SECTIONS, key)) throw new Error('Choose a valid profile section.');
  const audience = input.audience ?? 'private';
  if (!Object.hasOwn(JOBS_PROFILE_AUDIENCES, audience)) throw new Error('Choose one visibility audience.');
  if (key === 'nation' && audience === 'public') throw new Error('Nation-growth ideas may be Private or Applied jobs only.');
  const value = input.value || {};
  if (key === 'basics') {
    const name = text(value.name, 120);
    if (!name) throw new Error('Enter your name.');
    const email = text(value.email, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid contact email.');
    return { audience, value: { name, email, phone: text(value.phone, 40), location: text(value.location, 160), headline: text(value.headline, 160), summary: text(value.summary, 3000), education: rows(value.education, { qualification: 160, institution: 160, year: 40, score: 80 }), skills: rows(value.skills, { name: 80, level: 40 }, 40), projects: projectRows(value.projects), certificates: rows(value.certificates, { title: 160, issuer: 160, year: 40 }), languages: rows(value.languages, { name: 80, proficiency: 80 }) } };
  }
  if (key === 'experience') return { audience, value: { current: rows(value.current, { employer: 160, role: 160, from: 40, description: 3000 }), previous: rows(value.previous, { employer: 160, role: 160, from: 40, to: 40, description: 3000 }) } };
  if (key === 'knowledgebase') {
    if (value.apply_wishlist !== undefined && typeof value.apply_wishlist !== 'boolean') throw new Error('Choose a valid wishlist checkbox value.');
    return { audience, value: { knowledge: text(value.knowledge, 6000), apply_wishlist: value.apply_wishlist === true } };
  }
  const fields = {
    mindset: ['natural', 'positive', 'mindset'], direction: ['focus', 'development'],
    business: ['thoughts'], interests: ['industry', 'domain', 'scope'],
    nation: ['idea', 'resources', 'viability'], hustles: ['story', 'notes'], inspiration: ['inspiring', 'lessons', 'not_inspiring'],
  }[key];
  if (key === 'direction' && value.focus && !['Job', 'Family Business', 'Enterprise Development'].includes(value.focus)) throw new Error('Choose Job, Family Business or Enterprise Development.');
  return { audience, value: Object.fromEntries(fields.map(field => [field, text(value[field], 6000)])) };
}
// Resume-style templates for the public Home page. "standard" keeps the original page layout.
export const RESUME_TEMPLATES = {
  standard: { label: 'Standard page', description: 'The original Home page: every public section in order.', sidebar: false },
  classic: { label: 'Classic', description: 'A traditional one-column resume with clear section rules.', sidebar: false },
  modern: { label: 'Modern', description: 'Two columns with a tinted sidebar for contact, skills and languages.', sidebar: true },
  minimal: { label: 'Minimal', description: 'Quiet and spacious, with section names in a left margin.', sidebar: false },
  creative: { label: 'Creative', description: 'A bold accent header with your photo and card sections.', sidebar: true },
};
// The blocks a student can arrange on a resume template, and the profile section each one reads from.
export const RESUME_BLOCKS = {
  about: { label: 'About me', sections: ['basics'] },
  education: { label: 'Education', sections: ['basics'] },
  skills: { label: 'Skills', sections: ['basics'] },
  projects: { label: 'Projects', sections: ['basics'] },
  experience: { label: 'Experience', sections: ['experience'] },
  certificates: { label: 'Certificates', sections: ['basics'] },
  languages: { label: 'Languages', sections: ['basics'] },
  knowledge: { label: 'Knowledge', sections: ['knowledgebase'] },
  interests: { label: 'Interests & direction', sections: ['interests', 'direction'] },
  stories: { label: 'Mindset & stories', sections: ['mindset', 'business', 'hustles', 'inspiration'] },
};
const DEFAULT_ORDER = ['about', 'education', 'skills', 'projects', 'experience', 'certificates', 'languages', 'knowledge', 'interests', 'stories'];
const DEFAULT_SIDE = { modern: ['skills', 'languages', 'certificates'], creative: ['skills', 'languages'] };
/** The block order, hidden blocks and sidebar blocks to use for a template, filling in defaults. */
export function resumeLayout(home = {}) {
  const template = Object.hasOwn(RESUME_TEMPLATES, home.template) ? home.template : 'standard';
  const saved = home.layout || {};
  const known = key => Object.hasOwn(RESUME_BLOCKS, key);
  const order = [...new Set([...(Array.isArray(saved.order) ? saved.order.filter(known) : []), ...DEFAULT_ORDER])];
  const hidden = Array.isArray(saved.hidden) ? saved.hidden.filter(known) : [];
  const side = RESUME_TEMPLATES[template].sidebar ? Array.isArray(saved.side) ? saved.side.filter(known) : DEFAULT_SIDE[template] || [] : [];
  return { template, order, hidden, side };
}
function normalizeLayout(input) {
  if (input == null) return undefined;
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('Choose a valid resume layout.');
  const list = (value, label) => {
    if (value == null) return [];
    if (!Array.isArray(value) || value.length > DEFAULT_ORDER.length || value.some(key => !Object.hasOwn(RESUME_BLOCKS, key))) throw new Error(`Choose valid ${label}.`);
    return [...new Set(value)];
  };
  const layout = { order: list(input.order, 'resume sections'), hidden: list(input.hidden, 'hidden sections') };
  return input.side == null ? layout : { ...layout, side: list(input.side, 'sidebar sections') };
}
export function normalizeJobsHome(input = {}) {
  const accent = input.accent || '#166534';
  if (!/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Choose a valid accent colour.');
  if (input.theme && !['light', 'dark'].includes(input.theme)) throw new Error('Choose a light or dark Home page.');
  if (input.template != null && !Object.hasOwn(RESUME_TEMPLATES, input.template)) throw new Error('Choose one of the resume templates.');
  const photo = text(input.photo, 1000);
  if (photo) { let url; try { url = new URL(photo); } catch { throw new Error('Use an HTTPS photo URL.'); } if (url.protocol !== 'https:') throw new Error('Use an HTTPS photo URL.'); }
  const home = { title: text(input.title, 160), introduction: text(input.introduction, 3000), photo, accent, theme: input.theme || 'light', template: input.template || 'standard' };
  const layout = normalizeLayout(input.layout);
  return layout ? { ...home, layout } : home;
}
export function visibleJobsProfile(document, audience, enabled = Object.keys(JOBS_PROFILE_SECTIONS)) {
  const sections = {};
  for (const [key, section] of Object.entries(document?.sections || {})) {
    if (!Object.hasOwn(JOBS_PROFILE_SECTIONS, key) || !enabled.includes(key)) continue;
    if (audience === 'public' && (section.audience !== 'public' || key === 'nation')) continue;
    if (audience === 'applied_jobs' && !['public', 'applied_jobs'].includes(section.audience)) continue;
    sections[key] = section;
  }
  return { profileType: JOBS_PROFILE_TYPE, home: document?.home || normalizeJobsHome(), sections };
}
