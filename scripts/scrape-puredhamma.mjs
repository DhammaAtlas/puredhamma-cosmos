#!/usr/bin/env node
/**
 * Polite WordPress REST API scraper for PureDhamma.net pages.
 * Fetches all published pages via /wp-json/wp/v2/pages in paginated batches
 * and writes a deterministic snapshot + SHA-256 provenance manifest.
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const RAW_DIR = resolve(ROOT, 'data', 'raw');

const BASE_URL = 'https://puredhamma.net/wp-json/wp/v2/pages';
const PER_PAGE = 100;
const FIELDS = [
  'id',
  'date',
  'date_gmt',
  'modified',
  'modified_gmt',
  'slug',
  'status',
  'type',
  'link',
  'title',
  'content',
  'excerpt',
  'author',
  'parent',
  'menu_order',
].join(',');

const USER_AGENT = 'DhammaAtlas-PureDhammaCosmos/1.0 (+https://github.com/DhammaAtlas)';
const DELAY_MS = 450;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPageBatch(pageNum, attempt = 1) {
  const url = `${BASE_URL}?per_page=${PER_PAGE}&page=${pageNum}&status=publish&orderby=id&order=asc&_fields=${encodeURIComponent(FIELDS)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (res.status === 429 || res.status >= 500) {
    if (attempt <= 4) {
      const wait = DELAY_MS * Math.pow(2, attempt);
      console.warn(`  [retry ${attempt}] HTTP ${res.status} on page ${pageNum}, waiting ${wait}ms...`);
      await sleep(wait);
      return fetchPageBatch(pageNum, attempt + 1);
    }
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
  }

  const total = Number(res.headers.get('x-wp-total') || 0);
  const totalPages = Number(res.headers.get('x-wp-totalpages') || 0);
  const items = await res.json();
  return { items, total, totalPages };
}

async function main() {
  await mkdir(RAW_DIR, { recursive: true });
  const startedAt = new Date().toISOString();
  console.log(`Fetching PureDhamma pages from ${BASE_URL}...`);

  const first = await fetchPageBatch(1);
  const expectedTotal = first.total;
  const totalPages = first.totalPages;
  console.log(`  Batch 1/${totalPages}: ${first.items.length} pages (X-WP-Total: ${expectedTotal})`);

  const allPages = [...first.items];
  for (let p = 2; p <= totalPages; p++) {
    await sleep(DELAY_MS);
    const batch = await fetchPageBatch(p);
    console.log(`  Batch ${p}/${totalPages}: ${batch.items.length} pages`);
    allPages.push(...batch.items);
  }

  // Deduplicate by id and sort deterministically
  const byId = new Map();
  for (const item of allPages) {
    byId.set(item.id, item);
  }
  const sorted = [...byId.values()].sort((a, b) => a.id - b.id);

  const pagesPath = resolve(RAW_DIR, 'pages.json');
  const pagesJson = JSON.stringify(sorted, null, 2) + '\n';
  await writeFile(pagesPath, pagesJson, 'utf8');

  const sha256 = createHash('sha256').update(pagesJson, 'utf8').digest('hex');
  const manifest = {
    schema_version: 1,
    source_site: 'https://puredhamma.net/',
    api_endpoint: BASE_URL,
    scraped_at_utc: startedAt,
    completed_at_utc: new Date().toISOString(),
    expected_total: expectedTotal,
    fetched_count: sorted.length,
    total_api_batches: totalPages,
    pages_file: 'pages.json',
    pages_sha256: sha256,
    pages_bytes: Buffer.byteLength(pagesJson, 'utf8'),
    approval_note: 'Approved by site/project owner for PureDhamma Cosmos archival and reader display.',
  };

  const manifestPath = resolve(RAW_DIR, 'scrape-manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`\nDone! Saved ${sorted.length} pages (${(manifest.pages_bytes / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`SHA-256: ${sha256}`);
  console.log(`Manifest: ${manifestPath}`);
}

main().catch((err) => {
  console.error('Scrape failed:', err);
  process.exit(1);
});
