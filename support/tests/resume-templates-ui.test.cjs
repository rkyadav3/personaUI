const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { transformSync } = require('esbuild');
Module._extensions['.jsx'] = (module, file) => module._compile(transformSync(fs.readFileSync(file, 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, file);
Module._extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { normalizeJobsHome, normalizeJobsProfileSection, resumeLayout, visibleJobsProfile } = require('../../project/shared/jobsProfile.js');
const ResumeTemplate = require('../../project/src/components/resume/ResumeTemplate.jsx').default;
const ResumeDesigner = require('../../project/src/components/resume/ResumeDesigner.jsx').default;
const JobsProfileView = require('../../project/src/components/JobsProfileView.jsx').default;

const sections = {
  basics: { audience: 'public', value: { name: 'Asha Rao', headline: 'B.Tech student', email: 'asha@example.test', summary: 'Curious builder.', education: [{ qualification: 'B.Tech CSE', institution: 'State University', year: '2026', score: '8.7 CGPA' }], skills: [{ name: 'Python', level: 'Advanced' }], projects: [{ title: 'Campus app', link: 'javascript:alert(1)' }, { title: 'Bus tracker', link: 'https://example.test/bus' }] } },
  experience: { audience: 'private', value: { previous: [{ employer: 'Hidden Co', role: 'Intern' }] } },
};

test('home settings keep a valid template and layout and reject unknown ones', () => {
  const home = normalizeJobsHome({ template: 'modern', layout: { order: ['projects', 'about'], hidden: ['stories'] } });
  assert.equal(home.template, 'modern');
  assert.deepEqual(home.layout, { order: ['projects', 'about'], hidden: ['stories'] });
  assert.equal(normalizeJobsHome({}).template, 'standard');
  assert.throws(() => normalizeJobsHome({ template: 'fancy' }));
  assert.throws(() => normalizeJobsHome({ layout: { order: ['secrets'] } }));
  const layout = resumeLayout(home);
  assert.deepEqual(layout.order.slice(0, 3), ['projects', 'about', 'education']);
  assert.deepEqual(layout.side, ['skills', 'languages', 'certificates']);
  assert.deepEqual(resumeLayout({ template: 'classic', layout: { side: ['skills'] } }).side, []);
});

test('skills and projects are validated and project links must be web links', () => {
  const value = normalizeJobsProfileSection('basics', { value: { name: 'A', skills: [{ name: 'SQL', level: 'Beginner', extra: 'x' }], projects: [{ title: 'P', link: 'https://example.test' }] } }).value;
  assert.deepEqual(value.skills, [{ name: 'SQL', level: 'Beginner' }]);
  assert.equal(value.projects[0].link, 'https://example.test');
  assert.throws(() => normalizeJobsProfileSection('basics', { value: { name: 'A', projects: [{ title: 'P', link: 'javascript:alert(1)' }] } }), /link/);
});

test('every template renders public blocks in the chosen order and leaves private ones out', () => {
  for (const template of ['classic', 'modern', 'minimal', 'creative']) {
    const data = visibleJobsProfile({ sections, home: { template, layout: { order: ['skills', 'education'], hidden: ['about'] } } }, 'public');
    const html = renderToStaticMarkup(React.createElement(ResumeTemplate, { data }));
    assert.match(html, new RegExp(`resume-${template}`));
    assert.ok(html.indexOf('Python') < html.indexOf('B.Tech CSE'), `${template} keeps the chosen order`);
    assert.doesNotMatch(html, /Curious builder/, `${template} hides the hidden block`);
    assert.doesNotMatch(html, /Hidden Co/, `${template} leaves private sections out`);
    assert.doesNotMatch(html, /javascript:/, `${template} drops unsafe links`);
    assert.match(html, /href="https:\/\/example.test\/bus"/);
  }
});

test('the standard template keeps the original page and the others show a PDF download', () => {
  const standard = renderToStaticMarkup(React.createElement(JobsProfileView, { data: visibleJobsProfile({ sections, home: {} }, 'public') }));
  assert.match(standard, /jobs-profile-document/);
  assert.match(standard, /Python/);
  const resume = renderToStaticMarkup(React.createElement(JobsProfileView, { data: visibleJobsProfile({ sections, home: { template: 'classic' } }, 'public') }));
  assert.match(resume, /Download as PDF/);
  const embedded = renderToStaticMarkup(React.createElement(JobsProfileView, { data: visibleJobsProfile({ sections, home: { template: 'classic' } }, 'public'), embedded: true, preview: true }));
  assert.doesNotMatch(embedded, /Download as PDF/);
});

test('the arranger shows each block with its status and sidebar choice', () => {
  const html = renderToStaticMarkup(React.createElement(ResumeDesigner, { value: { template: 'modern' }, change() {}, document: { sections, home: {} }, enabled: ['basics', 'experience'], onOpenSection() {} }));
  assert.match(html, /role="radiogroup"/);
  assert.match(html, /Skills<\/strong><span class="resume-status is-live">On your page/);
  assert.match(html, /Experience<\/strong><span class="resume-status is-private">Not public yet/);
  assert.match(html, /Knowledge<\/strong><span class="resume-status is-off">Not available/);
  assert.match(html, /<option value="side" selected="">Sidebar<\/option>/);
});
