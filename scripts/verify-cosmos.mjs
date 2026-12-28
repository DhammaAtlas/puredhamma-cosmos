#!/usr/bin/env node
/**
 * Verifies integrity, SHA-256 hashes, graph edge validity, and shard coverage
 * for generated PureDhamma Cosmos data files.
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '..', 'web', 'public', 'data');

async function main() {
  const manifest = JSON.parse(await readFile(resolve(DATA_DIR, 'manifest.json'), 'utf8'));
  let checked = 0;

  for (const [relPath, meta] of Object.entries(manifest.files)) {
    const content = await readFile(resolve(DATA_DIR, relPath), 'utf8');
    const actualSha = createHash('sha256').update(content, 'utf8').digest('hex');
    const actualBytes = Buffer.byteLength(content, 'utf8');
    if (actualSha !== meta.sha256) {
      throw new Error(`SHA-256 mismatch on ${relPath}: expected ${meta.sha256}, got ${actualSha}`);
    }
    if (actualBytes !== meta.bytes) {
      throw new Error(`Byte size mismatch on ${relPath}: expected ${meta.bytes}, got ${actualBytes}`);
    }
    checked++;
  }

  const core = JSON.parse(await readFile(resolve(DATA_DIR, 'core.json'), 'utf8'));
  const essayIds = new Set(core.essays.map((e) => e.id));
  const sectionIds = new Set(core.sections.map((s) => s.id));
  const conceptIds = new Set(core.concepts.map((c) => c.id));
  const suttaIds = new Set(core.suttas.map((s) => s.id));

  if (core.essays.length < 800) {
    throw new Error(`Expected >= 800 essays, got ${core.essays.length}`);
  }

  for (const [src, dst] of core.edges) {
    if (!essayIds.has(src) || !essayIds.has(dst)) {
      throw new Error(`Dangling edge ${src} -> ${dst}`);
    }
  }

  const shardCache = new Map();
  for (const e of core.essays) {
    if (!sectionIds.has(e.section_id)) throw new Error(`Unknown section ${e.section_id} on essay ${e.id}`);
    for (const c of e.concepts) {
      if (!conceptIds.has(c)) throw new Error(`Unknown concept ${c} on essay ${e.id}`);
    }
    for (const s of e.suttas) {
      if (!suttaIds.has(s)) throw new Error(`Unknown sutta ${s} on essay ${e.id}`);
    }
    if (!shardCache.has(e.shard)) {
      shardCache.set(e.shard, JSON.parse(await readFile(resolve(DATA_DIR, 'essays', e.shard), 'utf8')));
    }
    const shard = shardCache.get(e.shard);
    const full = shard.essays[String(e.id)];
    if (!full) throw new Error(`Essay ${e.id} missing from ${e.shard}`);
    if (/<script\b/i.test(full.html)) throw new Error(`Unsafe <script> tag found in essay ${e.id}`);
  }

  console.log(`Verified ${checked} manifest files, ${core.essays.length} essays, ${core.edges.length} edges, ${core.concepts.length} concepts, ${core.suttas.length} suttas — ALL OK.`);
}

main().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
