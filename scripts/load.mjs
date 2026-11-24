/**
 * Reference loader: reads the repo and returns recipes with every reference resolved to its taxonomy entry.
 * This is what a site build (Astro content collection, Next.js, anything) needs. It doesn't validate;
 * run scripts/validate.mjs first (CI does).
 *
 *   import { loadRepo } from './scripts/load.mjs';
 *   const { recipes, taxonomy, surfaces } = loadRepo();
 *   const kitchen = recipes.filter((r) => r.destinations.some((d) => d.id === 'mcp-kitchen'));
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadRepo(root = DEFAULT_ROOT) {
  const y = (p) => YAML.parse(readFileSync(p, 'utf8'));
  const text = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : undefined);

  const taxonomy = {};
  for (const f of readdirSync(join(root, 'taxonomy')).filter((f) => f.endsWith('.yaml'))) {
    taxonomy[f.replace(/\.yaml$/, '')] = new Map(y(join(root, 'taxonomy', f)).map((i) => [i.id, i]));
  }
  const surfaces = new Map(
    readdirSync(join(root, 'surfaces')).filter((f) => f.endsWith('.yaml')).map((f) => {
      const s = y(join(root, 'surfaces', f));
      return [s.id, s];
    }),
  );
  const t = (vocab, id) => taxonomy[vocab].get(id);

  const raw = readdirSync(join(root, 'recipes'))
    .filter((d) => statSync(join(root, 'recipes', d)).isDirectory())
    .map((d) => ({ dir: join(root, 'recipes', d), r: y(join(root, 'recipes', d, 'recipe.yaml')) }));
  const brief = new Map(raw.map(({ r }) => [r.id, { id: r.id, title: r.title, summary: r.summary, type: t('recipe-types', r.type) }]));

  const file = (dir, path, zipVersion) => {
    if (!path) return undefined;
    const abs = join(dir, path);
    const name = path.split('/').pop();
    // A folder is zipped by the build, so its size is only known then.
    if (statSync(abs).isDirectory()) return { path, absolutePath: abs, isFolder: true, fileName: `${name}-v${zipVersion}.zip` };
    return { path, absolutePath: abs, bytes: statSync(abs).size, fileName: name };
  };

  const recipes = raw.map(({ dir, r }) => ({
    ...r,
    dir,
    type: t('recipe-types', r.type),
    level: t('levels', r.level),
    roles: r.roles.map((id) => t('roles', id)),
    aiApplications: r.aiApplications.map((id) => t('ai-applications', id)),
    models: { recommended: r.models.recommended.map((id) => t('ai-models', id)), note: r.models.note },
    connectors: (r.connectors ?? []).map((c) => ({ ...c, connector: t('connectors', c.id), access: t('access-levels', c.access) })),
    destinations: r.destinations.map((id) => surfaces.get(id)),
    featured: r.featured ?? {},
    related: (r.related ?? []).map((id) => brief.get(id)).filter(Boolean),
    whatItDoes: text(join(dir, 'what-it-does.md')),
    howToRun: text(join(dir, 'how-to-run.md')),
    payload: r.payload.kind === 'prompt'
      ? { ...r.payload, promptText: text(join(dir, r.payload.file)).replace(/\n$/, ''), variables: r.payload.variables ?? [] }
      : { ...r.payload, file: file(dir, r.payload.file, r.payload.version), previewText: r.payload.preview ? text(join(dir, r.payload.preview)).replace(/\n$/, '') : undefined },
    hero: r.hero ? { ...r.hero, file: file(dir, r.hero.file) } : undefined,
    gallery: (r.gallery ?? []).map((g) => ({ ...g, kind: t('media-types', g.kind), file: file(dir, g.file) })),
  }));

  return { recipes, taxonomy, surfaces };
}
