import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));

let esbuild;
try {
  esbuild = require('esbuild');
} catch {
  esbuild = require(resolve(__dirname, '../../../node_modules/.bun/node_modules/esbuild'));
}

const distDir = resolve(__dirname, 'dist');
await mkdir(distDir, { recursive: true });

const cssSource = await readFile(resolve(__dirname, 'ui/monoAi.css'), 'utf8');
await writeFile(resolve(distDir, 'main.css'), cssSource, 'utf8');

await esbuild.build({
  entryPoints: [resolve(__dirname, 'extension.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['es2020'],
  outfile: resolve(distDir, 'main.js'),
  jsx: 'automatic',
  external: [
    'react',
    'react-dom',
    'react-dom/client',
    'react/jsx-runtime',
    'react/jsx-dev-runtime',
    '@mscode/api',
    'mscode',
    '@mscode/ui',
  ],
  define: {
    __MONO_AI_CSS__: JSON.stringify(cssSource),
  },
  logLevel: 'info',
});
