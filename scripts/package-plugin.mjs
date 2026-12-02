#!/usr/bin/env node
/**
 * Packages plugins/pluralsight into dist/pluralsight-<version>.zip for submission.
 *
 *   node scripts/package-plugin.mjs
 *
 * Only the files the Agent Plugins manifest needs are included, at the top level of the archive:
 * plugin.json, mcp.json, skills/ and assets/. The archive is deterministic.
 * Placeholder values ("TODO: ...") in plugin.json print a warning but do not stop the build.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipDirectory } from './zip.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_DIRECTORY = join(ROOT, 'plugins', 'pluralsight');
const OUTPUT_DIRECTORY = join(ROOT, 'dist');
const PACKAGED_ENTRIES = ['plugin.json', 'mcp.json', 'skills', 'assets'];
const EXCLUDED_NAMES = new Set(['__pycache__', '.DS_Store']);

const missingEntries = PACKAGED_ENTRIES.filter((entry) => !existsSync(join(PLUGIN_DIRECTORY, entry)));
if (missingEntries.length > 0) {
  console.error(`ERROR missing from ${relative(ROOT, PLUGIN_DIRECTORY)}: ${missingEntries.join(', ')}`);
  process.exit(1);
}

const manifestText = readFileSync(join(PLUGIN_DIRECTORY, 'plugin.json'), 'utf8');
const { name, version } = JSON.parse(manifestText);

const placeholderCount = (manifestText.match(/"TODO:/g) ?? []).length;
if (placeholderCount > 0) {
  console.warn(`WARN plugin.json still has ${placeholderCount} "TODO:" placeholder value(s)`);
}

const stagingDirectory = mkdtempSync(join(tmpdir(), 'plugin-package-'));
try {
  for (const entry of PACKAGED_ENTRIES) {
    cpSync(join(PLUGIN_DIRECTORY, entry), join(stagingDirectory, entry), {
      recursive: true,
      filter: (source) => !EXCLUDED_NAMES.has(basename(source)),
    });
  }
  mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
  const archivePath = join(OUTPUT_DIRECTORY, `${name}-${version}.zip`);
  writeFileSync(archivePath, zipDirectory(stagingDirectory, ''));
  console.log(`Wrote ${relative(ROOT, archivePath)}`);
} finally {
  rmSync(stagingDirectory, { recursive: true, force: true });
}
