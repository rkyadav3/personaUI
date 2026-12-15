import path from 'node:path';
import { projectRoot, supportRoot } from './paths.mjs';

await import('./resolve-project.mjs');
const { createServer } = await import('vite');
const { default: react } = await import('@vitejs/plugin-react');

// Fixtures have a separate local server, outside the deployable application.
const server = await createServer({
  configFile: false,
  root: supportRoot,
  envDir: supportRoot,
  plugins: [react()],
  resolve: {
    alias: ['react', 'react-dom', 'react-router-dom'].map(name => ({ find: name, replacement: path.join(projectRoot, 'node_modules', name).replaceAll('\\', '/') })),
  },
  server: {
    host: '127.0.0.1',
    port: 5179,
    strictPort: true,
    fs: {
      allow: [projectRoot, supportRoot],
      deny: ['**/.env', '**/.env.*', '**/*.{crt,pem}', '**/.git/**'],
    },
  },
});

await server.listen();
console.log('Browser fixtures: http://127.0.0.1:5179/tests/browser/governance.html');
server.printUrls();
