import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../package.json', import.meta.url));

// MapLibre v6 ships a module worker, not the legacy *-csp-worker.js bundle.
// Its worker factory uses module mode for this same-origin .js destination.
try {
  const source = require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs');
  const publicDirectory = new URL('../public/', import.meta.url);
  mkdirSync(publicDirectory, { recursive: true });
  copyFileSync(source, new URL('maplibre-gl-csp-worker.js', publicDirectory));
} catch (error) {
  console.error(`Failed to copy the installed MapLibre worker for ${fileURLToPath(new URL('../', import.meta.url))}:`, error);
  process.exitCode = 1;
}
