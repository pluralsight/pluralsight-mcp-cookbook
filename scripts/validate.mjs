#!/usr/bin/env node
/**
 * Validates every recipe, taxonomy file and surface. Run in CI on every pull request.
 *
 *   node scripts/validate.mjs            # from the repo root
 *
 * JSON Schema checks the shape of each file. This script adds what a schema can't:
 * references across files, files on disk, prompt variables, and type/payload agreement.
 * Exit code 1 on any error; warnings print but pass.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import YAML from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const rel = (p) => relative(ROOT, p);

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const loadSchema = (f) => JSON.parse(readFileSync(join(ROOT, 'schema', f), 'utf8'));
const taxonomySchema = loadSchema('taxonomy.schema.json');
ajv.addSchema(taxonomySchema);
const validateRecipe = ajv.compile(loadSchema('recipe.schema.json'));
const validateSurface = ajv.compile(loadSchema('surface.schema.json'));

const readYaml = (p) => {
  try { return YAML.parse(readFileSync(p, 'utf8')); } catch (e) { err(rel(p), `not valid YAML (${e.message.split('\n')[0]})`); return undefined; }
};
const schemaErrors = (where, fn, data) => {
  if (!fn(data)) for (const e of fn.errors) err(where, `${e.instancePath || '/'} ${e.message}${e.params?.allowedValue !== undefined ? ` (${e.params.allowedValue})` : ''}`);
};

// ---------- Taxonomy ----------
const tax = {};
for (const name of Object.keys(taxonomySchema.$defs).filter((k) => !['id', 'label', 'https', 'base'].includes(k))) {
  const p = join(ROOT, 'taxonomy', `${name}.yaml`);
  if (!existsSync(p)) { err(`taxonomy/${name}.yaml`, 'missing'); continue; }
  const data = readYaml(p) ?? [];
  schemaErrors(rel(p), ajv.getSchema(`${taxonomySchema.$id}#/$defs/${name}`), data);
  tax[name] = new Map();
  for (const item of data) {
    if (tax[name].has(item.id)) err(rel(p), `duplicate id "${item.id}"`);
    tax[name].set(item.id, item);
    for (const k of ['logo', 'avatar']) if (item[k] && !existsSync(join(ROOT, 'taxonomy', item[k]))) err(rel(p), `${item.id}.${k} file ${item[k]} not found`);
  }
}

// ---------- Surfaces ----------
const surfaces = new Map();
for (const f of readdirSync(join(ROOT, 'surfaces')).filter((f) => f.endsWith('.yaml'))) {
  const p = join(ROOT, 'surfaces', f);
  const s = readYaml(p);
  if (!s) continue;
  schemaErrors(rel(p), validateSurface, s);
  if (`${s.id}.yaml` !== f) err(rel(p), `id "${s.id}" must match the file name`);
  for (const g of s.rules?.filters ?? []) if (g !== 'featured' && !tax[g]) err(rel(p), `filter "${g}" is not a taxonomy file`);
  surfaces.set(s.id, s);
}

// ---------- Recipes ----------
const recipesDir = join(ROOT, 'recipes');
const ids = readdirSync(recipesDir).filter((d) => statSync(join(recipesDir, d)).isDirectory());
const recipes = new Map();
for (const id of ids) {
  const p = join(recipesDir, id, 'recipe.yaml');
  if (!existsSync(p)) { err(`recipes/${id}`, 'no recipe.yaml'); continue; }
  const r = readYaml(p);
  if (r) recipes.set(id, r);
}

const MAX_PROMPT = 20000;
const MAX_FILE = 50 * 1024 * 1024;

for (const [folder, r] of recipes) {
  const dir = join(recipesDir, folder);
  const where = `recipes/${folder}`;
  schemaErrors(`${where}/recipe.yaml`, validateRecipe, r);
  if (r.id !== folder) err(where, `id "${r.id}" must match the folder name`);
  for (const f of new Set(['recipe.yaml', 'prompt.md', 'what-it-does.md', 'how-to-run.md', ...(r.payload?.file?.endsWith('.md') ? [r.payload.file] : [])])) {
    const fp = join(dir, f);
    if (existsSync(fp) && readFileSync(fp, 'utf8').includes('REPLACE ME')) err(`${where}/${f}`, 'still has placeholder text from the template (REPLACE ME)');
  }

  const ref = (vocab, value, field) => {
    const item = tax[vocab]?.get(value);
    if (!item) err(where, `${field} "${value}" is not in taxonomy/${vocab}.yaml`);
    else if (item.deprecated) warn(where, `${field} "${value}" is deprecated`);
    return item;
  };
  const t = ref('recipe-types', r.type, 'type');
  ref('levels', r.level, 'level');
  (r.roles ?? []).forEach((v) => ref('roles', v, 'roles'));
  (r.aiApplications ?? []).forEach((v) => ref('ai-applications', v, 'aiApplications'));
  (r.models?.recommended ?? []).forEach((v) => ref('ai-models', v, 'models.recommended'));
  for (const c of r.connectors ?? []) { ref('connectors', c.id, 'connectors.id'); ref('access-levels', c.access, `connectors[${c.id}].access`); }
  const seenConnectors = new Set();
  for (const c of r.connectors ?? []) { if (seenConnectors.has(c.id)) err(where, `connector "${c.id}" listed twice`); seenConnectors.add(c.id); }
  for (const d of r.destinations ?? []) if (!surfaces.has(d)) err(where, `destination "${d}" has no surfaces/${d}.yaml`);
  for (const s of Object.keys(r.featured ?? {})) if (!(r.destinations ?? []).includes(s)) err(where, `featured on "${s}" but it isn't in destinations`);
  for (const rel of r.related ?? []) {
    if (rel === r.id) err(where, 'related lists itself');
    else if (!recipes.has(rel)) err(where, `related recipe "${rel}" doesn't exist`);
  }
  if (t && r.payload && t.payload !== r.payload.kind) err(where, `type "${r.type}" needs a ${t.payload} payload, not ${r.payload.kind}`);

  for (const f of ['what-it-does.md', 'how-to-run.md']) {
    const fp = join(dir, f);
    if (!existsSync(fp) || !readFileSync(fp, 'utf8').trim()) err(where, `${f} is missing or empty`);
  }

  const used = new Set(['recipe.yaml', 'what-it-does.md', 'how-to-run.md']);
  const need = (file, field) => {
    if (!file) return;
    used.add(file);
    if (!existsSync(join(dir, file))) err(where, `${field} file ${file} not found`);
  };
  if (r.payload?.kind === 'prompt') {
    need(r.payload.file, 'payload.file');
    const fp = join(dir, r.payload.file ?? 'prompt.md');
    if (existsSync(fp)) {
      const text = readFileSync(fp, 'utf8');
      if (text.length > MAX_PROMPT) err(where, `prompt is ${text.length} characters (max ${MAX_PROMPT})`);
      const inText = new Set([...text.matchAll(/\[([A-Z0-9 _]+)\]/g)].map((m) => m[1]));
      for (const v of r.payload.variables ?? []) if (!inText.has(v)) err(where, `variable "${v}" doesn't appear as [${v}] in the prompt`);
      for (const v of inText) if (!(r.payload.variables ?? []).includes(v)) warn(where, `[${v}] is in the prompt but not in payload.variables`);
    }
  } else if (r.payload?.kind === 'file') {
    need(r.payload.file, 'payload.file');
    need(r.payload.preview, 'payload.preview');
    const fp = join(dir, r.payload.file ?? '');
    if (r.payload.file && existsSync(fp) && !statSync(fp).isDirectory() && statSync(fp).size > MAX_FILE) err(where, `${r.payload.file} is over 50 MB`);
  }
  need(r.hero?.file, 'hero.file');
  (r.gallery ?? []).forEach((g, i) => need(g.file, `gallery[${i}].file`));

  const walk = (d, base = '') => readdirSync(join(dir, d)).flatMap((f) => statSync(join(dir, d, f)).isDirectory() ? walk(join(d, f), `${base}${f}/`) : [`${base}${f}`]);
  const payloadDir = r.payload?.file && existsSync(join(dir, r.payload.file)) && statSync(join(dir, r.payload.file)).isDirectory() ? `${r.payload.file}/` : null;
  for (const f of walk('')) if (!used.has(f) && !(payloadDir && f.startsWith(payloadDir)) && !f.endsWith('.DS_Store')) warn(where, `${f} isn't referenced by recipe.yaml`);
}

for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
console.log(`\n${recipes.size} recipes, ${Object.keys(tax).length} taxonomy files, ${surfaces.size} surfaces: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
