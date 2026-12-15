import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { repositoryRoot, projectRoot, supportRoot, projectRequire } from './paths.mjs';

const generated = new Set(['node_modules', 'dist', '.vercel', '.git']);
function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (generated.has(entry.name)) return [];
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? filesIn(target) : entry.isFile() ? [target] : [];
  });
}
const relative = file => path.relative(repositoryRoot, file).replaceAll('\\', '/');
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const manifest = JSON.parse(readFileSync(path.join(supportRoot, 'reports/migration-manifest.json'), 'utf8'));
const allowedChanges = new Set([
  '.gitignore', 'project/package.json', 'project/package-lock.json', 'project/vercel.json',
  'support/docs/project-overview.md', ...manifest.updatedReferences.map(record => record.file),
]);
const issues = [];
const modifiedFiles = [];
let retainedOriginalFiles = 0;
for (const record of manifest.files) {
  const file = path.join(repositoryRoot, record.to);
  if (!existsSync(file)) { issues.push(`Missing original file: ${record.to}`); continue; }
  retainedOriginalFiles++;
  if (hash(file) !== record.sha256Before) {
    modifiedFiles.push(record.to);
    if (!allowedChanges.has(record.to)) issues.push(`Unexpected content change: ${record.to}`);
  }
}

const projectFiles = filesIn(projectRoot).map(relative);
const sourceFiles = projectFiles.filter(file => /^project\/(?:src|api|server|shared)\//.test(file));
for (const file of projectFiles) {
  if (/\.md$/i.test(file) || /(?:^|\/)(?:tests|docs|archive|artifacts|duplicates)(?:\/|$)/.test(file)
    || /\.(?:test|fixture|check)\.(?:js|jsx|cjs)$/.test(file)) {
    issues.push(`Supporting file is inside the production project: ${file}`);
  }
}
const projectPackage = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
if (projectPackage.devDependencies?.['@electric-sql/pglite']) issues.push('The test-only database dependency remains in project/package.json.');
const vercel = JSON.parse(readFileSync(path.join(projectRoot, 'vercel.json'), 'utf8'));
for (const entry of Object.keys(vercel.functions || {})) {
  if (!existsSync(path.join(projectRoot, entry))) issues.push(`Vercel function is missing: ${entry}`);
}

const { build } = projectRequire('esbuild');
const apiEntries = readdirSync(path.join(projectRoot, 'api')).filter(file => file.endsWith('.js')).map(file => `api/${file}`);
const options = {
  absWorkingDir: projectRoot, bundle: true, write: false, outdir: '.structure-audit',
  packages: 'external', platform: 'neutral', format: 'esm', metafile: true, logLevel: 'silent',
};
const runtime = await build({ ...options, entryPoints: ['src/main.jsx', ...apiEntries] });
const reachable = new Set(Object.keys(runtime.metafile.inputs).map(file => `project/${file.replaceAll('\\', '/')}`));
const unusedSourceFiles = sourceFiles.filter(file => !reachable.has(file));
issues.push(...unusedSourceFiles.map(file => `Unreferenced production source: ${file}`));
const fixtures = readdirSync(path.join(supportRoot, 'tests/browser'))
  .filter(file => file.endsWith('.fixture.jsx')).map(file => `../support/tests/browser/${file}`);
await build({ ...options, entryPoints: fixtures });

const originalGroups = new Map();
for (const record of manifest.files) {
  const group = originalGroups.get(record.sha256Before) || [];
  group.push(record.to);
  originalGroups.set(record.sha256Before, group);
}
const duplicateGroups = [...originalGroups.values()].filter(group => group.length > 1);
const report = {
  scope: manifest.scope,
  originalFiles: manifest.files.length,
  retainedOriginalFiles,
  unchangedOriginalFiles: retainedOriginalFiles - modifiedFiles.length,
  modifiedFiles,
  productionFiles: projectFiles.length,
  productionSourceFiles: sourceFiles.length,
  reachableSourceFiles: sourceFiles.length - unusedSourceFiles.length,
  apiEntrypoints: apiEntries.length,
  compiledBrowserFixtures: fixtures.length,
  databaseSqlFiles: projectFiles.filter(file => file.endsWith('.sql')).length,
  individualDatabaseScripts: projectFiles.filter(file => file.endsWith('.sql') && file !== 'project/supabase/install.sql').length,
  freshDatabaseInstaller: existsSync(path.join(projectRoot, 'supabase/install.sql')),
  unusedSourceFiles,
  duplicateGroups,
  issues,
};
writeFileSync(path.join(supportRoot, 'reports/structure-check.json'), JSON.stringify(report, null, 2) + '\n');
const duplicateRows = duplicateGroups.flatMap(group => {
  const canonical = group.find(file => file.startsWith('support/artifacts/')) || group[0];
  return group.filter(file => file !== canonical).map(file => `| \`${file}\` | \`${canonical}\` |`);
});
writeFileSync(path.join(supportRoot, 'reports/structure-check.md'), [
  '# Structure verification', '',
  `Scope: ${manifest.scope}. Original-file inventory: ${manifest.date}.`, '',
  `- Original files retained: ${retainedOriginalFiles}/${manifest.files.length}.`,
  `- Original files preserved without content changes: ${report.unchangedOriginalFiles}.`,
  `- Files updated for paths, package configuration, deployment, or current documentation: ${modifiedFiles.length}.`,
  `- Production files, excluding generated dependencies and builds: ${projectFiles.length}.`,
  `- Production source files reachable from the app and ${apiEntries.length} API entry points: ${report.reachableSourceFiles}/${sourceFiles.length}.`,
  `- Individual database SQL scripts retained with the application: ${report.individualDatabaseScripts}.`,
  `- Single fresh database installer available: ${report.freshDatabaseInstaller ? 'project/supabase/install.sql' : 'no'}.`,
  `- Browser fixtures compiled with their new import paths: ${fixtures.length}.`, '',
  '## Preserved duplicate snapshots', '',
  '| Archived redundant copy | Retained reference copy |', '| --- | --- |', ...duplicateRows, '',
  '## Integrity checks', '',
  issues.length ? issues.map(issue => `- ${issue}`).join('\n') : 'All checked paths, content hashes, production boundaries, and source references passed.', '',
  'The inventory records filenames, sizes, and hashes. It does not contain environment-variable values. Generated node_modules, dist, and .vercel directories are excluded from owned-file checks.', '',
].join('\n'));

console.log(JSON.stringify({ retainedOriginalFiles, originalFiles: manifest.files.length, productionSourceFiles: sourceFiles.length, compiledBrowserFixtures: fixtures.length, issues }, null, 2));
if (issues.length) process.exitCode = 1;
