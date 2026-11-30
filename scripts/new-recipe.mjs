#!/usr/bin/env node
/**
 * Creates recipes/<id>/ from a template, with the id and dates filled in.
 *
 *   npm run new-recipe -- my-recipe-id            a prompt recipe
 *   npm run new-recipe -- my-recipe-id --skill    a skill or other downloadable file
 */
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const skill = args.includes('--skill');
const id = args.find((a) => !a.startsWith('--'));

const fail = (msg) => { console.error(`error: ${msg}`); process.exit(1); };
if (!id) fail('give the recipe an id.\n  npm run new-recipe -- my-recipe-id [--skill]');
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length < 3 || id.length > 80) {
  fail(`"${id}" is not a valid id. Use 3 to 80 lowercase letters and digits joined by single hyphens, e.g. team-activity-90.`);
}
const dest = join(ROOT, 'recipes', id);
if (existsSync(dest)) fail(`recipes/${id} already exists.`);

cpSync(join(ROOT, 'templates', skill ? 'skill-recipe' : 'prompt-recipe'), dest, { recursive: true });

const now = new Date().toISOString();
const placeholder = skill ? 'my-skill-id' : 'my-recipe-id';
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
for (const file of files(dest)) {
  const text = readFileSync(file, 'utf8')
    .replaceAll(placeholder, id)
    .replace(/^(lastVerified: )\S+/m, `$1${now.slice(0, 10)}`)
    .replace(/^(updated: )\S+/m, `$1${now}`);
  writeFileSync(file, text);
}

console.log(`Created recipes/${id}/\n
Next:
  1. Edit the files in it (recipe.yaml has a comment on every field). Replace every value marked REPLACE ME.
  2. Run the ${skill ? 'skill' : 'prompt'} end to end, then check lastVerified is that day.
  3. npm run validate
  4. Open a pull request.`);
