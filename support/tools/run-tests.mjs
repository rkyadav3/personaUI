import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { projectRoot, supportRoot } from './paths.mjs';

const args = process.argv.slice(2);
const coverage = args.includes('--coverage');
const coverageModules = JSON.parse(readFileSync(new URL('../coverage.config.json', import.meta.url), 'utf8'));
const testDirectory = path.join(supportRoot, 'tests');
const tests = readdirSync(testDirectory)
  .filter(file => /\.test\.(?:js|cjs)$/.test(file))
  .sort()
  .map(file => path.join(testDirectory, file));
if (!tests.length) throw new Error('No test files were found in support/tests.');

const result = spawnSync(process.execPath, [
  '--import', new URL('./resolve-project.mjs', import.meta.url).href,
  '--test',
  `--test-concurrency=${coverage ? 2 : 4}`,
  ...(coverage ? ['--experimental-test-coverage', ...coverageModules.map(file => `--test-coverage-include=${file}`)] : []),
  ...args.filter(arg => arg !== '--coverage'),
  ...tests,
], { cwd: projectRoot, stdio: 'inherit' });

if (result.error) throw result.error;
if (result.signal) console.error(`The test process stopped with signal ${result.signal}.`);
process.exitCode = result.status ?? 1;
