import { readFileSync } from 'node:fs';
import { createRequire, isBuiltin, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { projectPackageUrl, supportPackageUrl, testRootUrl, toolRootUrl, projectRequire } from './paths.mjs';

const supportPackage = JSON.parse(readFileSync(new URL(supportPackageUrl), 'utf8'));
const testDependencies = new Set(Object.keys(supportPackage.devDependencies || {}));
const supportRequire = createRequire(supportPackageUrl);

// Only test/tool imports are redirected. Application packages keep their normal
// dependency resolution, and UI tests use the application's single React copy.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const supportImporter = context.parentURL?.startsWith(testRootUrl) || context.parentURL?.startsWith(toolRootUrl);
    if (!supportImporter || isBuiltin(specifier)
      || specifier.startsWith('.') || specifier.startsWith('/')
      || /^[a-z][a-z\d+.-]*:/i.test(specifier)) {
      return nextResolve(specifier, context);
    }
    const parts = specifier.split('/');
    const packageName = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    const parentURL = testDependencies.has(packageName) ? supportPackageUrl : projectPackageUrl;
    // The default CommonJS resolver retains its original parent module even
    // when parentURL changes, so resolve that case to an explicit file URL.
    if (context.conditions.includes('require')) {
      const resolver = testDependencies.has(packageName) ? supportRequire : projectRequire;
      return { url: pathToFileURL(resolver.resolve(specifier)).href, shortCircuit: true };
    }
    return nextResolve(specifier, { ...context, parentURL });
  },
});
