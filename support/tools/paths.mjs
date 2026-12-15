import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
export const projectRoot = fileURLToPath(new URL('../../project/', import.meta.url));
export const supportRoot = fileURLToPath(new URL('../', import.meta.url));
export const projectPackageUrl = new URL('../../project/package.json', import.meta.url).href;
export const supportPackageUrl = new URL('../package.json', import.meta.url).href;
export const testRootUrl = new URL('../tests/', import.meta.url).href;
export const toolRootUrl = new URL('./', import.meta.url).href;
export const projectRequire = createRequire(projectPackageUrl);
