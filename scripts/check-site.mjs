#!/usr/bin/env node
/**
 * Checks that the code itself isn't broken (run by `npm run validate`, after the build):
 *   - every script in scripts/ and every <script> in site/ parses
 *   - dist/recipes.json exists and every file it points to (downloads, screenshots) is in dist/
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

for (const f of walk(join(ROOT, 'scripts')).filter((f) => f.endsWith('.mjs'))) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errors.push(`${f}: ${e.stderr.toString().split('\n').slice(0, 3).join(' ')}`); }
}

for (const f of walk(join(ROOT, 'site')).filter((f) => f.endsWith('.html'))) {
  const blocks = [...readFileSync(f, 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  blocks.forEach((m, i) => {
    try { new vm.Script(m[1]); } catch (e) { errors.push(`${f} (script ${i + 1}): ${e.message}`); }
  });
}

const json = join(ROOT, 'dist', 'recipes.json');
if (!existsSync(json)) errors.push('dist/recipes.json was not built');
else {
  const urls = (r) => [r.payload.file?.url, r.hero?.url, ...r.gallery.map((g) => g.url)].filter(Boolean);
  for (const r of JSON.parse(readFileSync(json, "utf8")).recipes) {
    for (const u of urls(r)) if (!existsSync(join(ROOT, 'dist', u))) errors.push(`recipe ${r.id}: missing dist${u}`);
  }
}
if (!existsSync(join(ROOT, 'dist', 'index.html')) || !existsSync(join(ROOT, 'dist', 'recipes', 'index.html'))) errors.push('site pages were not copied to dist/');

if (errors.length) { console.error(errors.map((e) => `error: ${e}`).join('\n')); process.exit(1); }
console.log('Code check passed: scripts and site scripts parse, build output is complete.');
