import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const webPackage = new URL('../package.json', import.meta.url);
const require = createRequire(webPackage);
const installedWorker = readFileSync(require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'));
const scripts = JSON.parse(readFileSync(webPackage, 'utf8')).scripts;

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'map-worker-'));
  const web = path.join(root, 'web');
  const dependency = path.join(web, 'node_modules/maplibre-gl/dist');
  mkdirSync(path.join(web, 'scripts'), { recursive: true });
  mkdirSync(dependency, { recursive: true });
  writeFileSync(path.join(web, 'package.json'), '{}');
  writeFileSync(path.join(web, 'node_modules/maplibre-gl/package.json'),
    JSON.stringify({ name: 'maplibre-gl', exports: { './dist/*': './dist/*' } }));
  const source = path.join(dependency, 'maplibre-gl-worker.mjs');
  writeFileSync(source, installedWorker);
  const script = path.join(web, 'scripts/copy-map-worker.mjs');
  copyFileSync(new URL('./copy-map-worker.mjs', import.meta.url), script);
  const output = path.join(web, 'public/maplibre-gl-csp-worker.js');
  return { root, web, source, script, output,
    run: () => spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' }),
    cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('CLI copies exact installed bytes from another cwd, repeats and regenerates missing output', () => {
  const f = fixture();
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt === 2) rmSync(path.dirname(f.output), { recursive: true });
      const result = f.run();
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(readFileSync(f.output), installedWorker);
    }
  } finally { f.cleanup(); }
});

test('missing installed worker fails clearly without producing an asset', () => {
  const f = fixture();
  try {
    rmSync(f.source);
    const result = f.run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Failed to copy the installed MapLibre worker/);
    assert.equal(existsSync(f.output), false);
  } finally { f.cleanup(); }
});

test('postinstall and explicit dev/build chains regenerate before Next without pre/post hooks', () => {
  assert.equal(scripts.postinstall, 'node scripts/copy-map-worker.mjs');
  const rootScripts = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')).scripts;
  assert.equal(rootScripts['dev:web'], 'pnpm --filter @plataforma/web dev');
  assert.match(rootScripts.build, /pnpm -r run build/);
  for (const [name, next] of [['dev', 'next dev -p 3000'], ['build', 'next build']]) {
    assert.equal(scripts[name], `${scripts.postinstall} && ${next}`);
    const f = fixture();
    try {
      const verify = path.join(f.web, 'verify.cjs');
      const started = path.join(f.web, 'next-started');
      writeFileSync(verify, `
const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(started)}, 'started');
require('node:assert/strict').deepEqual(
  fs.readFileSync(${JSON.stringify(f.output)}),
  fs.readFileSync(${JSON.stringify(f.source)})
);
`);
      // Exercise the exact chained shell expression, replacing only Next (no server/build).
      const command = scripts[name].replace('node ', `"${process.execPath}" `)
        .replace(next, `"${process.execPath}" "${verify}"`);
      const result = spawnSync(command, { cwd: f.web, shell: true, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(existsSync(started), true);
      rmSync(started);
      rmSync(f.output);
      rmSync(f.source);
      const failed = spawnSync(command, { cwd: f.web, shell: true, encoding: 'utf8' });
      assert.equal(failed.status, 1, failed.stderr);
      assert.match(failed.stderr, /Failed to copy/);
      assert.equal(existsSync(started), false);
    } finally { f.cleanup(); }
  }
});
