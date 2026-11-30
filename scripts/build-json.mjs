#!/usr/bin/env node
/**
 * Builds dist/: the site (copied from site/), dist/recipes.json, and dist/assets/, one artifact any site
 * (the MCP Kitchen site, or any other) can fetch or vendor without knowing the repo layout.
 *
 *   node scripts/build-json.mjs
 */
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRepo } from './load.mjs';
import { zipDirectory } from './zip.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist');

const { recipes, taxonomy, surfaces } = loadRepo(ROOT);
rmSync(OUT, { recursive: true, force: true });
cpSync(join(ROOT, 'site'), OUT, { recursive: true });

/** Copies a recipe file to dist/assets/<recipe>/<path> and returns its public path. A folder is zipped. */
const publish = (r, f) => {
  if (!f) return undefined;
  const to = join('assets', r.id, f.isFolder ? join(dirname(f.path), f.fileName) : f.path);
  mkdirSync(dirname(join(OUT, to)), { recursive: true });
  if (f.isFolder) {
    const zip = zipDirectory(f.absolutePath, f.path.split('/').pop());
    writeFileSync(join(OUT, to), zip);
    return { url: `/${to}`, fileName: f.fileName, bytes: zip.length };
  }
  copyFileSync(f.absolutePath, join(OUT, to));
  return { url: `/${to}`, fileName: f.fileName, bytes: f.bytes };
};
const label = (x) => x && { id: x.id, label: x.label };

const out = recipes
  .map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    type: { ...label(r.type), action: r.type.action },
    level: { ...label(r.level), order: r.level.order },
    roles: r.roles.map(label),
    aiApplications: r.aiApplications.map((a) => ({ ...label(a), setupUrl: a.setupUrl })),
    models: { recommended: r.models.recommended.map((m) => ({ ...label(m), vendor: m.vendor })), note: r.models.note },
    connectors: r.connectors.map((c) => ({
      ...label(c.connector), shortLabel: c.connector.shortLabel, docsUrl: c.connector.docsUrl,
      access: label(c.access), purpose: c.purpose, required: c.required,
    })),
    destinations: r.destinations.map((d) => d.id),
    featured: r.featured,
    related: r.related.map((x) => ({ id: x.id, title: x.title, summary: x.summary, type: label(x.type) })),
    lastVerified: r.lastVerified,
    updated: r.updated,
    whatItDoes: r.whatItDoes,
    howToRun: r.howToRun,
    payload: r.payload.kind === 'prompt'
      ? { kind: 'prompt', promptText: r.payload.promptText, variables: r.payload.variables }
      : { kind: 'file', file: publish(r, r.payload.file), version: r.payload.version, installCommand: r.payload.installCommand, previewText: r.payload.previewText, sourceUrl: r.payload.sourceUrl },
    hero: r.hero && { ...publish(r, r.hero.file), alt: r.hero.alt },
    gallery: r.gallery.map((g) => ({ kind: g.kind.id, ...(g.file ? publish(r, g.file) : { embedUrl: g.embedUrl }), alt: g.alt, caption: g.caption })),
  }));

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'recipes.json'), JSON.stringify({
  version: 1,
  builtAt: new Date().toISOString(),
  surfaces: [...surfaces.values()],
  taxonomy: Object.fromEntries(Object.entries(taxonomy).map(([k, m]) => [k, [...m.values()].filter((x) => !x.deprecated)])),
  recipes: out,
}, null, 2) + '\n');
console.log(`dist/recipes.json: ${out.length} recipes`);
