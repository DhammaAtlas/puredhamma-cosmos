#!/usr/bin/env node
/**
 * Build script for PureDhamma Cosmos.
 * Reads data/raw/pages.json + dhamma-ontology canonical concepts,
 * cleans HTML for safe in-app reading, extracts topic hierarchy,
 * internal cross-links, SuttaCentral citations, Pāli concept signals,
 * computes PageRank & deterministic 3D cosmos coordinates, and emits
 * web/public/data/core.json + lazy-loaded essay shards + SHA-256 manifest.
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const RAW_PAGES_PATH = resolve(ROOT, 'data', 'raw', 'pages.json');
const RAW_MANIFEST_PATH = resolve(ROOT, 'data', 'raw', 'scrape-manifest.json');
const ONTOLOGY_SRC = resolve(ROOT, '..', 'dhamma-ontology', 'ontology', 'canonical-concepts.json');
const ONTOLOGY_PIN = resolve(ROOT, 'data', 'ontology-pin.json');
const OUT_DIR = resolve(ROOT, 'web', 'public', 'data');
const SHARDS_DIR = resolve(OUT_DIR, 'essays');

const SHARD_SIZE = 50;

// PureDhamma-specific key Pāli terms supplementing dhamma-ontology canonical concepts
export const PUREDHAMMA_EXTRA_CONCEPTS = [
  { id: 'gandhabba', pali: 'gandhabba', en: 'Gandhabba (mental body / lifestream)', aliases: ['gandhabba', 'gandhabbaya', 'manomaya kaya', 'manomayakaya'] },
  { id: 'gati', pali: 'gati', en: 'Gati (ingrained habits / character)', aliases: ['gati', 'bhava gati'] },
  { id: 'hadaya_vatthu', pali: 'hadaya vatthu', en: 'Hadaya Vatthu (seat of thought)', aliases: ['hadaya vatthu', 'hadayavatthu'] },
  { id: 'javana', pali: 'javana', en: 'Javana (impulsive thought-moments)', aliases: ['javana'] },
  { id: 'citta_vithi', pali: 'citta vīthi', en: 'Citta Vīthi (thought process)', aliases: ['citta vithi', 'cittavithi'] },
  { id: 'idappaccayata', pali: 'idappaccayatā', en: 'Idappaccayatā (specific conditionality)', aliases: ['idappaccayata'] },
  { id: 'tilakkhana', pali: 'tilakkhaṇa', en: 'Tilakkhaṇa (three characteristics)', aliases: ['tilakkhana'] },
  { id: 'vipallasa', pali: 'vipallāsa', en: 'Vipallāsa (perversions of perception)', aliases: ['vipallasa'] },
  { id: 'abhisankhara', pali: 'abhisaṅkhāra', en: 'Abhisaṅkhāra (kammic formations)', aliases: ['abhisankhara'] },
  { id: 'vacisankhara', pali: 'vacī saṅkhāra', en: 'Vacī Saṅkhāra (verbal / conscious thoughts)', aliases: ['vaci sankhara', 'vacisankhara'] },
  { id: 'manosankhara', pali: 'mano saṅkhāra', en: 'Mano Saṅkhāra (automatic mental formations)', aliases: ['mano sankhara', 'manosankhara'] },
  { id: 'kayasankhara', pali: 'kāya saṅkhāra', en: 'Kāya Saṅkhāra (bodily formations)', aliases: ['kaya sankhara', 'kayasankhara'] },
  { id: 'pabhassara_citta', pali: 'pabhassara citta', en: 'Pabhassara Citta (luminous mind)', aliases: ['pabhassara'] },
  { id: 'sakkaya_ditthi', pali: 'sakkāya diṭṭhi', en: 'Sakkāya Diṭṭhi (identity view)', aliases: ['sakkaya ditthi', 'sakkayaditthi'] },
  { id: 'dasa_akusala', pali: 'dasa akusala', en: 'Dasa Akusala (ten unwholesome deeds)', aliases: ['dasa akusala'] },
  { id: 'kamma_bija', pali: 'kamma bīja', en: 'Kamma Bīja (kammic seeds)', aliases: ['kamma bija', 'kammabija'] },
  { id: 'aramma', pali: 'ārammaṇa', en: 'Ārammaṇa (sensory / mental object)', aliases: ['arammana'] },
  { id: 'cetasika', pali: 'cetasika', en: 'Cetasika (mental factors)', aliases: ['cetasika'] },
  { id: 'suddhastaka', pali: 'suddhaṭṭhaka', en: 'Suddhaṭṭhaka (fundamental unit of matter)', aliases: ['suddhatthaka', 'suddhastaka'] },
  { id: 'pasada_rupa', pali: 'pasāda rūpa', en: 'Pasāda Rūpa (internal sense bases)', aliases: ['pasada rupa', 'pasadarupa'] },
  { id: 'anantarika_kamma', pali: 'ānantarika kamma', en: 'Ānantarika Kamma (heinous kamma)', aliases: ['anantarika'] },
  { id: 'samma_ditthi', pali: 'sammā diṭṭhi', en: 'Sammā Diṭṭhi (Right View)', aliases: ['samma ditthi', 'sammaditthi'] },
  { id: 'anapana', pali: 'ānāpāna', en: 'Ānāpāna (taking in wholesome / discarding unwholesome)', aliases: ['anapana', 'anapanasati'] },
  { id: 'satipatthana', pali: 'satipaṭṭhāna', en: 'Satipaṭṭhāna (foundations of mindfulness)', aliases: ['satipatthana'] },
  { id: 'paticca_samuppada', pali: 'paṭicca samuppāda', en: 'Paṭicca Samuppāda (Dependent Origination)', aliases: ['paticca samuppada', 'paticcasamuppada'] },
  { id: 'abhidhamma', pali: 'abhidhamma', en: 'Abhidhamma (higher teachings)', aliases: ['abhidhamma'] },
  { id: 'niramisa_sukha', pali: 'nirāmisa sukha', en: 'Nirāmisa Sukha (non-sensual joy)', aliases: ['niramisa'] },
  { id: 'assada', pali: 'assāda', en: 'Assāda (sensory gratification)', aliases: ['assada'] },
  { id: 'adinava', pali: 'ādīnava', en: 'Ādīnava (danger / bad consequences)', aliases: ['adinava'] },
  { id: 'nissarana', pali: 'nissaraṇa', en: 'Nissaraṇa (escape / release)', aliases: ['nissarana'] },
  { id: 'pancupadanakkhandha', pali: 'pañcupādānakkhandha', en: 'Pañcupādānakkhandha (five clinging aggregates)', aliases: ['pancupadanakkhandha', 'panchupadanakkhandha', 'pancakkhandha'] },
  { id: 'kama_loka', pali: 'kāma loka', en: 'Kāma Loka (sensual realm)', aliases: ['kama loka', 'kamaloka'] },
  { id: 'rupa_loka', pali: 'rūpa loka', en: 'Rūpa Loka (fine-material realm)', aliases: ['rupa loka', 'rupaloka'] },
  { id: 'arupa_loka', pali: 'arūpa loka', en: 'Arūpa Loka (immaterial realm)', aliases: ['arupa loka', 'arupaloka'] },
  { id: 'vaci_sankhara_vitakka', pali: 'vitakka vicāra', en: 'Vitakka & Vicāra (initial & sustained thought)', aliases: ['vitakka', 'vicara'] },
];

// Curated display names & harmonious astronomical palette for top-level topic clusters
const SECTION_META = {
  'dhamma-essentials': { name: 'Dhamma Essentials', color: '#e6be6c' },
  'three-levels-of-practice': { name: 'Three Levels of Practice', color: '#8ac9b4' },
  'dhamma': { name: 'Pure Dhamma Core', color: '#d4af37' },
  'paticca-samuppada': { name: 'Paṭicca Samuppāda', color: '#c4a6ec' },
  'living-dhamma': { name: 'Living Dhamma', color: '#79b8d1' },
  'abhidhamma': { name: 'Abhidhamma', color: '#e3967a' },
  'dhamma-and-science': { name: 'Dhamma & Science', color: '#70c4a8' },
  'bhavana-meditation': { name: 'Bhāvanā (Meditation)', color: '#a8b8f0' },
  'elephants-in-the-room': { name: 'Elephants in the Room', color: '#e8a85e' },
  'new-revised-posts': { name: 'New & Revised Posts', color: '#d9c58e' },
  'sutta-interpretations': { name: 'Sutta Interpretations', color: '#b79be6' },
  'historical-background': { name: 'Historical Background', color: '#c7a27c' },
  'is-there-a-self': { name: 'Is There a Self?', color: '#df8fa6' },
  'tables-and-summaries': { name: 'Tables & Summaries', color: '#8ebcd4' },
  'working-towards-good-rebirths': { name: 'Working Towards Good Rebirths', color: '#9ec989' },
  'dhamma-and-philosophy': { name: 'Dhamma & Philosophy', color: '#bfa6db' },
  'quantum-mechanics-buddhism-buddha-dhamma': { name: 'Quantum Mechanics & Dhamma', color: '#6ec5c0' },
  'buddhism-in-charts': { name: 'Buddhism in Charts', color: '#d9b56c' },
  'myths-or-realities': { name: 'Myths or Realities', color: '#db8c7e' },
  'buddhist-chanting': { name: 'Buddhist Chanting', color: '#c8b3e8' },
  'dhammapada': { name: 'Dhammapada', color: '#e5cf80' },
  'buddha-dhamma-systematic': { name: 'Systematic Buddha Dhamma', color: '#8ec4a8' },
  'book-reviews': { name: 'Book Reviews', color: '#b5a898' },
  'recent-topical': { name: 'Recent & Topical Essays', color: '#f2d084' },
};

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  rarr: '→',
  larr: '←',
  harr: '↔',
  times: '×',
  middot: '·',
  bull: '•',
  deg: '°',
  sect: '§',
};

export function decodeHtmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    })
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
}

export function foldDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function stripHtmlToText(html) {
  if (!html) return '';
  const cleaned = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|br)[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(cleaned)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function normalizePureDhammaUrl(rawUrl) {
  try {
    const u = new URL(rawUrl, 'https://puredhamma.net/');
    if (!/(^|\.)puredhamma\.net$/i.test(u.hostname)) return null;
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, '').toLowerCase();
    return path || '/';
  } catch {
    return null;
  }
}

export function parseSuttaCentralId(href) {
  if (!href) return null;
  const m = String(href).match(/suttacentral\.net\/([a-z]{2,4}\d+(?:\.\d+)*(?:-\d+)?)(?:[/?#]|$)/i);
  if (!m) return null;
  return m[1].toLowerCase();
}

export function classifyNikaya(suttaId) {
  const prefix = (suttaId.match(/^[a-z]+/i)?.[0] || '').toLowerCase();
  if (prefix === 'dn') return 'DN';
  if (prefix === 'mn') return 'MN';
  if (prefix === 'sn') return 'SN';
  if (prefix === 'an') return 'AN';
  if (['kp', 'dhp', 'ud', 'iti', 'snp', 'vv', 'pv', 'thag', 'thig', 'ja', 'mnd', 'cnd', 'ps', 'tha-ap', 'thi-ap', 'bv', 'cp', 'mil', 'ne', 'pe'].includes(prefix)) return 'KN';
  if (['ds', 'vb', 'dt', 'pp', 'kv', 'ya', 'patthana'].includes(prefix)) return 'Abhidhamma';
  if (['pli-tv', 'bu', 'bi', 'kd', 'pvr'].includes(prefix)) return 'Vinaya';
  return 'Canonical';
}

export function formatSuttaLabel(suttaId) {
  const m = suttaId.match(/^([a-z]+)(.+)$/i);
  if (!m) return suttaId.toUpperCase();
  const [, prefix, num] = m;
  const upperMap = {
    dn: 'DN',
    mn: 'MN',
    sn: 'SN',
    an: 'AN',
    dhp: 'Dhp',
    snp: 'Snp',
    ud: 'Ud',
    iti: 'Iti',
    kp: 'Kp',
    thag: 'Thag',
    thig: 'Thig',
    vv: 'Vv',
    pv: 'Pv',
    ja: 'Ja',
    mil: 'Mil',
    vb: 'Vb',
    ds: 'Ds',
    kv: 'Kv',
    pp: 'Pp',
    ps: 'Ps',
  };
  return `${upperMap[prefix.toLowerCase()] || prefix.toUpperCase()} ${num}`;
}

/**
 * Clean WordPress HTML into safe, theme-friendly scholarly HTML.
 * Preserves headings, paragraphs, lists, tables, blockquotes, figures, and links,
 * annotates internal PureDhamma links with data-pd-id and SuttaCentral links with data-sutta-id.
 */
export function cleanEssayHtml(rawHtml, urlToPageId) {
  if (!rawHtml) return { html: '', headings: [] };
  let html = String(rawHtml);

  // Remove dangerous or noisy blocks
  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/<button[\s\S]*?<\/button>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<ins[\s\S]*?<\/ins>/gi, '');

  // Strip event handlers, inline styles, WP classes/IDs that fight dark/parchment theme
  html = html
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(/\s+data-[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(/\s+(?:width|height|border|cellpadding|cellspacing|align|bgcolor|color)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Remove empty font/span wrappers while keeping inner text
  html = html
    .replace(/<\/?font[^>]*>/gi, '')
    .replace(/<span[^>]*>/gi, '')
    .replace(/<\/span>/gi, '');

  // Rewrite <a> tags safely and annotate internal PureDhamma & SuttaCentral links
  html = html.replace(/<a\s+([^>]*?)>/gi, (full, attrs) => {
    const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const rawHref = hrefMatch ? decodeHtmlEntities(hrefMatch[1] ?? hrefMatch[2] ?? '').trim() : '';
    if (!rawHref || /^javascript:/i.test(rawHref)) {
      return '<a rel="noreferrer">';
    }
    const safeHref = rawHref.replace(/"/g, '&quot;');
    const pdPath = normalizePureDhammaUrl(rawHref);
    if (pdPath && urlToPageId.has(pdPath)) {
      const targetId = urlToPageId.get(pdPath);
      return `<a href="${safeHref}" data-pd-id="${targetId}" class="pd-internal-link">`;
    }
    const scId = parseSuttaCentralId(rawHref);
    if (scId) {
      return `<a href="${safeHref}" data-sutta-id="${scId}" target="_blank" rel="noreferrer" class="pd-sutta-link">`;
    }
    return `<a href="${safeHref}" target="_blank" rel="noreferrer">`;
  });

  // Make images lazy-loaded and responsive
  html = html.replace(/<img\s+([^>]*?)>/gi, (full, attrs) => {
    const srcMatch = attrs.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const altMatch = attrs.match(/alt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = (srcMatch ? (srcMatch[1] ?? srcMatch[2]) : '').trim();
    if (!src || /^javascript:/i.test(src)) return '';
    const alt = (altMatch ? (altMatch[1] ?? altMatch[2]) : '').replace(/"/g, '&quot;');
    return `<img src="${src.replace(/"/g, '&quot;')}" alt="${alt}" loading="lazy" decoding="async">`;
  });

  // Extract headings and add deterministic anchor IDs
  const headings = [];
  let hIdx = 0;
  html = html.replace(/<h([1-4])([^>]*)>([\s\S]*?)<\/h\1>/gi, (full, level, attrs, inner) => {
    const text = stripHtmlToText(inner).trim();
    if (!text) return '';
    const id = `sec-${++hIdx}`;
    const lvl = Math.max(2, Math.min(4, Number(level)));
    headings.push({ id, level: lvl, text });
    return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
  });

  // Remove completely empty paragraphs
  html = html.replace(/<p[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '');

  return { html: html.trim(), headings };
}

function buildConceptLexicon(canonicalJson) {
  const concepts = new Map();

  for (const [id, entry] of Object.entries(canonicalJson.concepts || {})) {
    const aliases = new Set();
    for (const a of entry.romanized_aliases || []) {
      const folded = foldDiacritics(a).replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
      if (folded.length >= 4) aliases.add(folded);
    }
    // Skip ultra-ambiguous short English-colliding words like "mana", "kama" (only keep >=4 and exclude common English collisions)
    const collisions = new Set(['mana', 'magg', 'sila', 'dana', 'rata', 'kaya', 'sata', 'dosa', 'loka', 'bala', 'papa', 'raga', 'moha', 'soka', 'jara', 'naga', 'yakkha', 'mara', 'sara', 'vada', 'pada']);
    const cleanAliases = [...aliases].filter((a) => !collisions.has(a));
    // Re-add high-value Pāli terms that rarely collide in English Dhamma essays if they are specific enough
    if (['kamma', 'dukkha', 'anicca', 'anatta', 'nibbana', 'sanna', 'vedana', 'rupa', 'vinnana', 'sankhara', 'tanha', 'upadana', 'bhava', 'jati', 'avijja', 'asava', 'dhatu', 'sati', 'samadhi', 'panna', 'jhana', 'metta', 'karuna', 'mudita', 'upekkha', 'saddha', 'viriya', 'sila', 'dana', 'lobha', 'dosa', 'moha', 'raga', 'kilesa', 'nivarana', 'indriya', 'bojjhanga', 'arahant', 'sotapanna', 'sakadagami', 'anagami', 'bodhisatta', 'buddha', 'dhamma', 'sangha', 'sutta', 'vinaya', 'khandha', 'ayatana', 'phassa', 'cetana', 'manasikara', 'citta', 'mano', 'deva', 'brahma', 'peta', 'niraya', 'samsara', 'magga', 'phala', 'kusala', 'akusala', 'punna', 'papa', 'ditthi', 'vicikiccha', 'silabbata', 'anusaya', 'samyojana', 'sanyojana', 'iddhipada', 'patimokkha', 'uposatha', 'vassa', 'vipassana', 'samatha', 'kammatthana', 'yoniso', 'appamada', 'hiri', 'ottappa', 'khanti', 'sacca', 'adhitthana', 'nekkhamma', 'paticca', 'sankappa', 'vayama', 'ajiva', 'kammanta', 'vaca', 'chanda', 'piti', 'passaddhi', 'sukha', 'somanassa', 'domanassa'].includes(id)) {
      for (const a of entry.romanized_aliases || []) {
        const folded = foldDiacritics(a).replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
        if (folded.length >= 4 && !cleanAliases.includes(folded)) cleanAliases.push(folded);
      }
      if (!cleanAliases.includes(id.replace(/_/g, ' ')) && id.length >= 4) {
        cleanAliases.push(id.replace(/_/g, ' '));
      }
    }
    if (!cleanAliases.length) continue;
    const paliDisplay = entry.romanized_aliases?.[0] || id.replace(/_/g, ' ');
    concepts.set(id, {
      id,
      tier: 'canonical',
      pali: paliDisplay,
      pali_sinhala: entry.names?.pi || '',
      sinhala: entry.names?.si || '',
      en: entry.names?.en || paliDisplay,
      aliases: [...new Set(cleanAliases)],
      dpd_url: `https://dpdict.net/?q=${encodeURIComponent(paliDisplay)}`,
    });
  }

  for (const extra of PUREDHAMMA_EXTRA_CONCEPTS) {
    if (concepts.has(extra.id)) {
      const existing = concepts.get(extra.id);
      for (const a of extra.aliases) {
        if (!existing.aliases.includes(a)) existing.aliases.push(a);
      }
    } else {
      concepts.set(extra.id, {
        id: extra.id,
        tier: 'puredhamma_term',
        pali: extra.pali,
        pali_sinhala: '',
        sinhala: '',
        en: extra.en,
        aliases: [...new Set(extra.aliases)],
        dpd_url: `https://dpdict.net/?q=${encodeURIComponent(extra.pali)}`,
      });
    }
  }

  // Compile alias lookup regex per concept
  const compiled = [];
  for (const c of concepts.values()) {
    const escaped = c.aliases
      .sort((a, b) => b.length - a.length)
      .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+'));
    const re = new RegExp(`(?<![a-z])(?:${escaped.join('|')})(?![a-z])`, 'g');
    compiled.push({ ...c, re });
  }
  return compiled.sort((a, b) => a.id.localeCompare(b.id));
}

function computePageRank(nodeIds, edges, damping = 0.85, iterations = 100) {
  const N = nodeIds.length;
  if (!N) return new Map();
  const outMap = new Map(nodeIds.map((id) => [id, []]));
  const inMap = new Map(nodeIds.map((id) => [id, []]));

  for (const [src, dst] of edges) {
    if (src === dst) continue;
    if (outMap.has(src) && inMap.has(dst)) {
      outMap.get(src).push(dst);
      inMap.get(dst).push(src);
    }
  }

  let rank = new Map(nodeIds.map((id) => [id, 1 / N]));
  for (let iter = 0; iter < iterations; iter++) {
    let danglingMass = 0;
    for (const id of nodeIds) {
      if (outMap.get(id).length === 0) danglingMass += rank.get(id);
    }
    const base = (1 - damping) / N + (damping * danglingMass) / N;
    const next = new Map();
    let l1 = 0;
    for (const id of nodeIds) {
      let sum = 0;
      for (const src of inMap.get(id)) {
        sum += rank.get(src) / outMap.get(src).length;
      }
      const val = base + damping * sum;
      next.set(id, val);
      l1 += Math.abs(val - rank.get(id));
    }
    rank = next;
    if (l1 < 1e-12) break;
  }
  return rank;
}

function computeCosmosCoordinates(sections, essays) {
  // Place topic clusters on a golden-spiral celestial armillary sphere
  const sortedSections = [...sections].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const sectionCenters = new Map();

  sortedSections.forEach((sec, idx) => {
    const t = sortedSections.length > 1 ? idx / (sortedSections.length - 1) : 0;
    const y = (1 - 2 * t) * 7.2;
    const radiusAtY = Math.sqrt(Math.max(0.15, 1 - Math.pow(y / 8.2, 2))) * 11.5;
    const theta = idx * goldenAngle;
    const cx = Math.cos(theta) * radiusAtY;
    const cz = Math.sin(theta) * radiusAtY;
    const center = [round3(cx), round3(y), round3(cz)];
    sec.center = center;
    sectionCenters.set(sec.id, center);
  });

  // Group essays by section and place them in tight local star-clusters around their section center,
  // with higher-PageRank hub essays closer to the cluster core.
  const bySec = new Map();
  for (const e of essays) {
    if (!bySec.has(e.section_id)) bySec.set(e.section_id, []);
    bySec.get(e.section_id).push(e);
  }

  for (const [secId, group] of bySec.entries()) {
    const [cx, cy, cz] = sectionCenters.get(secId) || [0, 0, 0];
    group.sort((a, b) => b.pagerank - a.pagerank || a.id - b.id);
    group.forEach((essay, i) => {
      const n = group.length;
      if (n === 1) {
        essay.pos = [cx, cy, cz];
        return;
      }
      const rNorm = Math.sqrt((i + 0.6) / n);
      const localRadius = (1.1 + Math.min(2.6, Math.sqrt(n) * 0.34)) * rNorm;
      const phi = Math.acos(1 - (2 * ((i + 0.5) / n)));
      const theta = i * goldenAngle * 2.1;
      const x = cx + localRadius * Math.sin(phi) * Math.cos(theta);
      const y = cy + localRadius * Math.cos(phi) * 0.72;
      const z = cz + localRadius * Math.sin(phi) * Math.sin(theta);
      essay.pos = [round3(x), round3(y), round3(z)];
    });
  }
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function sha256(str) {
  return createHash('sha256').update(str, 'utf8').digest('hex');
}

function prettySectionName(slug) {
  if (SECTION_META[slug]) return SECTION_META[slug].name;
  return slug
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function sectionColor(slug, idx) {
  if (SECTION_META[slug]) return SECTION_META[slug].color;
  const fallback = ['#d4af37', '#8ac9b4', '#c4a6ec', '#79b8d1', '#e3967a', '#df8fa6'];
  return fallback[idx % fallback.length];
}

async function main() {
  console.log('Building PureDhamma Cosmos dataset...');

  const [rawPagesText, rawManifestText] = await Promise.all([
    readFile(RAW_PAGES_PATH, 'utf8'),
    readFile(RAW_MANIFEST_PATH, 'utf8'),
  ]);
  const rawPages = JSON.parse(rawPagesText);
  const rawManifest = JSON.parse(rawManifestText);

  // Pin dhamma-ontology canonical concepts locally
  let canonicalJson;
  try {
    const ontText = await readFile(ONTOLOGY_SRC, 'utf8');
    canonicalJson = JSON.parse(ontText);
    await writeFile(ONTOLOGY_PIN, ontText, 'utf8');
  } catch {
    canonicalJson = JSON.parse(await readFile(ONTOLOGY_PIN, 'utf8'));
  }

  const lexicon = buildConceptLexicon(canonicalJson);
  console.log(`Loaded ${rawPages.length} raw pages and ${lexicon.length} Pāli/canonical concepts.`);

  // Index pages by ID and normalized URL path
  const pageById = new Map();
  const urlToPageId = new Map();
  const childrenByParent = new Map();

  for (const p of rawPages) {
    pageById.set(p.id, p);
    const normPath = normalizePureDhammaUrl(p.link);
    if (normPath) urlToPageId.set(normPath, p.id);
    if (p.parent) {
      if (!childrenByParent.has(p.parent)) childrenByParent.set(p.parent, []);
      childrenByParent.get(p.parent).push(p.id);
    }
  }

  function resolveSectionId(page) {
    try {
      const u = new URL(page.link);
      const segs = u.pathname.split('/').filter(Boolean);
      if (segs.length >= 2) return decodeURIComponent(segs[0]).toLowerCase();
      if (segs.length === 1 && SECTION_META[segs[0].toLowerCase()]) {
        return segs[0].toLowerCase();
      }
    } catch {
      // ignore
    }
    // Walk up WordPress parent chain
    let cur = page.parent;
    const seen = new Set([page.id]);
    while (cur && pageById.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const anc = pageById.get(cur);
      try {
        const u = new URL(anc.link);
        const segs = u.pathname.split('/').filter(Boolean);
        if (segs.length >= 1 && SECTION_META[segs[0].toLowerCase()]) {
          return segs[0].toLowerCase();
        }
        if (segs.length >= 2) return decodeURIComponent(segs[0]).toLowerCase();
      } catch {
        // ignore
      }
      cur = anc.parent;
    }
    return 'recent-topical';
  }

  // First pass: extract clean text, HTML, links, concepts, suttas
  const essays = [];
  const fullEssays = [];
  const edgeSet = new Set();
  const edges = [];
  const inboundMap = new Map();
  const outboundMap = new Map();
  const conceptStats = new Map();
  const suttaStats = new Map();

  for (const p of rawPages) {
    const title = decodeHtmlEntities(p.title?.rendered || '').trim() || `Untitled (${p.id})`;
    const rawHtml = p.content?.rendered || '';
    const plainText = stripHtmlToText(rawHtml);
    const words = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
    const readMin = Math.max(1, Math.round(words / 220));
    const sectionId = resolveSectionId(p);

    // Excerpt
    let excerpt = stripHtmlToText(p.excerpt?.rendered || '');
    excerpt = excerpt.replace(/\s*Read more\s*$/i, '').trim();
    if (!excerpt || excerpt.length < 30) {
      excerpt = plainText.slice(0, 220).replace(/\s+\S*$/, '') + (plainText.length > 220 ? '…' : '');
    } else if (excerpt.length > 240) {
      excerpt = excerpt.slice(0, 236).replace(/\s+\S*$/, '') + '…';
    }

    const { html: cleanHtml, headings } = cleanEssayHtml(rawHtml, urlToPageId);

    // Extract outbound internal links and SuttaCentral links
    const outTargets = new Set();
    const pageSuttas = new Map(); // suttaId -> first full href

    for (const m of rawHtml.matchAll(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const href = decodeHtmlEntities(m[1] ?? m[2] ?? '').trim();
      if (!href) continue;

      const pdPath = normalizePureDhammaUrl(href);
      if (pdPath && urlToPageId.has(pdPath)) {
        const targetId = urlToPageId.get(pdPath);
        if (targetId !== p.id) {
          outTargets.add(targetId);
          const key = `${p.id}->${targetId}`;
          if (!edgeSet.has(key)) {
            edgeSet.add(key);
            edges.push([p.id, targetId]);
          }
        }
      }

      const scId = parseSuttaCentralId(href);
      if (scId && !pageSuttas.has(scId)) {
        pageSuttas.set(scId, href);
      }
    }

    outboundMap.set(p.id, [...outTargets].sort((a, b) => a - b));
    for (const t of outTargets) {
      if (!inboundMap.has(t)) inboundMap.set(t, []);
      inboundMap.get(t).push(p.id);
    }

    // Concept lexical extraction (title weighted +3 bonus for ranking, exact counts preserved)
    const foldedTitle = foldDiacritics(title);
    const foldedBody = foldDiacritics(plainText);
    const matchedConcepts = [];

    for (const c of lexicon) {
      const titleMatches = foldedTitle.match(c.re);
      const bodyMatches = foldedBody.match(c.re);
      const tCount = titleMatches ? titleMatches.length : 0;
      const bCount = bodyMatches ? bodyMatches.length : 0;
      const total = tCount + bCount;
      if (total > 0) {
        matchedConcepts.push({ id: c.id, count: total, score: tCount * 5 + bCount });
        if (!conceptStats.has(c.id)) {
          conceptStats.set(c.id, {
            id: c.id,
            tier: c.tier,
            pali: c.pali,
            pali_sinhala: c.pali_sinhala,
            sinhala: c.sinhala,
            en: c.en,
            dpd_url: c.dpd_url,
            essay_count: 0,
            total_mentions: 0,
            essays: [],
          });
        }
        const cs = conceptStats.get(c.id);
        cs.essay_count += 1;
        cs.total_mentions += total;
        cs.essays.push({ id: p.id, count: total, score: tCount * 5 + bCount });
      }
    }

    matchedConcepts.sort((a, b) => b.score - a.score || b.count - a.count || a.id.localeCompare(b.id));

    // Track suttas
    const suttaList = [...pageSuttas.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([scId, url]) => {
        if (!suttaStats.has(scId)) {
          suttaStats.set(scId, {
            id: scId,
            label: formatSuttaLabel(scId),
            nikaya: classifyNikaya(scId),
            url: `https://suttacentral.net/${scId}`,
            essay_count: 0,
            essays: [],
          });
        }
        const ss = suttaStats.get(scId);
        ss.essay_count += 1;
        ss.essays.push(p.id);
        return { id: scId, label: formatSuttaLabel(scId), nikaya: classifyNikaya(scId), url };
      });

    essays.push({
      id: p.id,
      slug: p.slug,
      title,
      date: (p.date || '').slice(0, 10),
      modified: (p.modified || '').slice(0, 10),
      url: p.link,
      section_id: sectionId,
      parent_id: p.parent || 0,
      children_ids: (childrenByParent.get(p.id) || []).sort((a, b) => a - b),
      word_count: words,
      read_min: readMin,
      excerpt,
      concepts: matchedConcepts.slice(0, 10).map((c) => c.id),
      suttas: suttaList.map((s) => s.id),
      out_degree: outTargets.size,
      in_degree: 0, // filled below
      pagerank: 0, // filled below
      shard: '', // filled below
      pos: [0, 0, 0],
    });

    fullEssays.push({
      id: p.id,
      title,
      url: p.link,
      date: (p.date || '').slice(0, 10),
      modified: (p.modified || '').slice(0, 10),
      section_id: sectionId,
      parent_id: p.parent || 0,
      word_count: words,
      read_min: readMin,
      headings,
      concepts: matchedConcepts.slice(0, 20).map(({ id, count }) => ({ id, count })),
      suttas: suttaList,
      outbound_ids: [...outTargets].sort((a, b) => a - b),
      inbound_ids: [], // filled below
      html: cleanHtml,
    });
  }

  // Compute inbound counts and PageRank
  const essayIds = essays.map((e) => e.id);
  const prMap = computePageRank(essayIds, edges);

  const essayById = new Map(essays.map((e) => [e.id, e]));
  const fullById = new Map(fullEssays.map((e) => [e.id, e]));

  for (const e of essays) {
    const inb = (inboundMap.get(e.id) || []).sort((a, b) => a - b);
    e.in_degree = inb.length;
    e.pagerank = Number((prMap.get(e.id) || 0).toFixed(6));
    fullById.get(e.id).inbound_ids = inb;
  }

  // Build sections summary
  const secCounts = new Map();
  for (const e of essays) {
    secCounts.set(e.section_id, (secCounts.get(e.section_id) || 0) + 1);
  }
  const sections = [...secCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id, count], idx) => ({
      id,
      name: prettySectionName(id),
      color: sectionColor(id, idx),
      count,
      center: [0, 0, 0],
    }));

  // Compute deterministic 3D coordinates for Cosmos
  computeCosmosCoordinates(sections, essays);

  // Assign deterministic shards (sorted by section then PageRank desc for locality)
  const shardOrder = [...essays].sort(
    (a, b) => a.section_id.localeCompare(b.section_id) || b.pagerank - a.pagerank || a.id - b.id
  );

  await rm(SHARDS_DIR, { recursive: true, force: true });
  await mkdir(SHARDS_DIR, { recursive: true });

  const shardManifest = {};
  const shardCount = Math.ceil(shardOrder.length / SHARD_SIZE);
  for (let i = 0; i < shardCount; i++) {
    const shardName = `shard-${String(i).padStart(2, '0')}.json`;
    const slice = shardOrder.slice(i * SHARD_SIZE, (i + 1) * SHARD_SIZE);
    const records = {};
    for (const e of slice) {
      e.shard = shardName;
      records[String(e.id)] = fullById.get(e.id);
    }
    const payload = JSON.stringify({ shard: shardName, count: slice.length, essays: records });
    await writeFile(resolve(SHARDS_DIR, shardName), payload, 'utf8');
    shardManifest[`essays/${shardName}`] = {
      bytes: Buffer.byteLength(payload, 'utf8'),
      sha256: sha256(payload),
      count: slice.length,
    };
  }

  // Finalize concepts & suttas sorted by prevalence
  const concepts = [...conceptStats.values()]
    .map((c) => {
      c.essays.sort((a, b) => b.score - a.score || b.count - a.count || a.id - b.id);
      return {
        id: c.id,
        tier: c.tier,
        pali: c.pali,
        pali_sinhala: c.pali_sinhala,
        sinhala: c.sinhala,
        en: c.en,
        dpd_url: c.dpd_url,
        essay_count: c.essay_count,
        total_mentions: c.total_mentions,
        top_essays: c.essays.slice(0, 12).map((x) => x.id),
      };
    })
    .sort((a, b) => b.essay_count - a.essay_count || b.total_mentions - a.total_mentions || a.id.localeCompare(b.id));

  const suttas = [...suttaStats.values()]
    .map((s) => ({
      ...s,
      essays: [...new Set(s.essays)].sort((a, b) => (essayById.get(b)?.pagerank || 0) - (essayById.get(a)?.pagerank || 0)),
    }))
    .sort((a, b) => b.essay_count - a.essay_count || a.id.localeCompare(b.id));

  // Find featured entry essay ("Saññā – What It Really Means" or top PageRank)
  const featuredEssay =
    essays.find((e) => e.url === 'https://puredhamma.net/' || /saññā.*what it really means/i.test(e.title)) ||
    [...essays].sort((a, b) => b.pagerank - a.pagerank)[0];

  const totalWords = essays.reduce((acc, e) => acc + e.word_count, 0);
  const nikayaCounts = {};
  for (const s of suttas) {
    nikayaCounts[s.nikaya] = (nikayaCounts[s.nikaya] || 0) + 1;
  }

  const coreData = {
    schema_version: 1,
    generated_at_utc: new Date().toISOString(),
    source: {
      site: 'https://puredhamma.net/',
      scraped_at_utc: rawManifest.scraped_at_utc,
      raw_pages_sha256: rawManifest.pages_sha256,
      ontology_release: canonicalJson.source_release || 'v153',
      ontology_sha256: canonicalJson.source_sha256 || '',
    },
    stats: {
      essays: essays.length,
      sections: sections.length,
      internal_links: edges.length,
      concepts_matched: concepts.length,
      suttas_cited: suttas.length,
      total_words: totalWords,
      shards: shardCount,
      nikaya_counts: nikayaCounts,
    },
    featured_essay_id: featuredEssay?.id || essays[0]?.id,
    sections,
    concepts,
    suttas,
    essays: essays.sort((a, b) => b.pagerank - a.pagerank || a.id - b.id),
    edges,
  };

  const coreJson = JSON.stringify(coreData);
  await writeFile(resolve(OUT_DIR, 'core.json'), coreJson, 'utf8');

  const manifest = {
    schema_version: 1,
    generated_at_utc: coreData.generated_at_utc,
    source_raw_sha256: rawManifest.pages_sha256,
    files: {
      'core.json': {
        bytes: Buffer.byteLength(coreJson, 'utf8'),
        sha256: sha256(coreJson),
      },
      ...shardManifest,
    },
  };
  await writeFile(resolve(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log('\nPureDhamma Cosmos build complete!');
  console.log(`  Essays:         ${coreData.stats.essays}`);
  console.log(`  Topic clusters: ${coreData.stats.sections}`);
  console.log(`  Cross-links:    ${coreData.stats.internal_links}`);
  console.log(`  Pāli concepts:  ${coreData.stats.concepts_matched}`);
  console.log(`  Unique Suttas:  ${coreData.stats.suttas_cited} (${JSON.stringify(nikayaCounts)})`);
  console.log(`  Total words:    ${totalWords.toLocaleString()}`);
  console.log(`  core.json:      ${(Buffer.byteLength(coreJson, 'utf8') / 1024).toFixed(1)} KiB`);
  console.log(`  Essay shards:   ${shardCount}`);
  console.log(`  Featured:       #${featuredEssay?.id} "${featuredEssay?.title}"`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Build failed:', err);
    process.exit(1);
  });
}
