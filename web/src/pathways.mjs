/**
 * Guided study pathways and unified Command Palette search across
 * PureDhamma essays, topic clusters, Pāli concepts, and Tipiṭaka Suttas.
 */

import { foldText } from './graph-model.mjs';

export const STUDY_PATHWAYS = [
  {
    id: 'sanna-perception',
    title: 'Saññā & Distorted Perception',
    subtitle: 'How perception constructs the experienced world',
    conceptId: 'sanna',
    query: 'sanna',
    accent: '#e6be6c',
  },
  {
    id: 'paticca-samuppada',
    title: 'Paṭicca Samuppāda Cycles',
    subtitle: 'Dependent Origination during a lifetime & across rebirths',
    sectionId: 'paticca-samuppada',
    conceptId: 'paticca_samuppada',
    accent: '#c4a6ec',
  },
  {
    id: 'tilakkhana',
    title: 'Anicca, Dukkha, Anatta',
    subtitle: 'PureDhamma exposition of the Three Characteristics',
    conceptId: 'anicca',
    accent: '#73c4b0',
  },
  {
    id: 'gandhabba-lifestream',
    title: 'Gandhabba & Lifestream',
    subtitle: 'Mental body, conception, and rebirth mechanics',
    conceptId: 'gandhabba',
    accent: '#e3967a',
  },
  {
    id: 'gati-asava',
    title: 'Gati, Āsava & Kamma',
    subtitle: 'Ingrained habits, cravings, and kamma generation',
    conceptId: 'gati',
    accent: '#79b8d1',
  },
  {
    id: 'sutta-foundations',
    title: 'Sutta Interpretations',
    subtitle: 'Direct Pāli sutta analyses linked to SuttaCentral',
    sectionId: 'sutta-interpretations',
    accent: '#b79be6',
  },
];

/**
 * Unified grouped search for the Command Palette (⌘K / /).
 * Returns top matches across essays, topics, Pāli concepts, and Tipiṭaka Suttas.
 */
export function searchUniverse(core, rawQuery, limits = { essays: 8, concepts: 5, suttas: 5, sections: 4 }) {
  if (!core) return [];
  const q = foldText(rawQuery);
  const items = [];

  if (!q) {
    // Default suggestions: featured + top PageRank hubs + top concepts + top suttas
    const featured = core.essayById.get(core.featured_essay_id);
    if (featured) {
      items.push({
        key: `essay:${featured.id}`,
        kind: 'essay',
        id: featured.id,
        title: featured.title,
        meta: `Featured · ${core.sectionById.get(featured.section_id)?.name || ''}`,
      });
    }
    for (const e of core.essays.slice(0, 5)) {
      if (e.id === core.featured_essay_id) continue;
      items.push({
        key: `essay:${e.id}`,
        kind: 'essay',
        id: e.id,
        title: e.title,
        meta: `${core.sectionById.get(e.section_id)?.name || ''} · ${e.in_degree} inbound citations`,
      });
    }
    for (const c of core.concepts.slice(0, 4)) {
      items.push({
        key: `concept:${c.id}`,
        kind: 'concept',
        id: c.id,
        title: c.pali,
        meta: `${c.en} · ${c.essay_count} essays`,
      });
    }
    for (const s of core.suttas.slice(0, 4)) {
      items.push({
        key: `sutta:${s.id}`,
        kind: 'sutta',
        id: s.id,
        title: s.label,
        meta: `${s.nikaya} · cited in ${s.essay_count} essays`,
      });
    }
    return items;
  }

  // Sections
  let sCount = 0;
  for (const sec of core.sections) {
    if (foldText(sec.name).includes(q) || foldText(sec.id).includes(q)) {
      items.push({
        key: `section:${sec.id}`,
        kind: 'section',
        id: sec.id,
        title: sec.name,
        meta: `Topic cluster · ${sec.count} essays`,
        color: sec.color,
      });
      if (++sCount >= limits.sections) break;
    }
  }

  // Pāli concepts (prioritize prefix matches)
  const conceptHits = [];
  for (const c of core.concepts) {
    const p = foldText(c.pali);
    const en = foldText(c.en);
    const id = foldText(c.id);
    if (p.includes(q) || en.includes(q) || id.includes(q)) {
      const score = (p.startsWith(q) || id.startsWith(q) ? 1000 : 0) + c.essay_count;
      conceptHits.push({ c, score });
    }
  }
  conceptHits
    .sort((a, b) => b.score - a.score)
    .slice(0, limits.concepts)
    .forEach(({ c }) => {
      items.push({
        key: `concept:${c.id}`,
        kind: 'concept',
        id: c.id,
        title: c.pali,
        meta: `${c.en} · ${c.essay_count} essays`,
      });
    });

  // Suttas
  const qCompact = q.replace(/\s+/g, '');
  const suttaHits = [];
  for (const s of core.suttas) {
    const lbl = foldText(s.label);
    const id = foldText(s.id);
    if (lbl.includes(q) || id.includes(qCompact) || foldText(s.nikaya) === q) {
      const score = (id === qCompact || lbl === q ? 2000 : id.startsWith(qCompact) ? 800 : 0) + s.essay_count;
      suttaHits.push({ s, score });
    }
  }
  suttaHits
    .sort((a, b) => b.score - a.score)
    .slice(0, limits.suttas)
    .forEach(({ s }) => {
      items.push({
        key: `sutta:${s.id}`,
        kind: 'sutta',
        id: s.id,
        title: s.label,
        meta: `${s.nikaya} · cited in ${s.essay_count} essays`,
      });
    });

  // Essays (prioritize exact title prefix, then title match, then excerpt)
  const essayHits = [];
  for (const e of core.essays) {
    const t = foldText(e.title);
    const ex = foldText(e.excerpt);
    let score = 0;
    if (t.startsWith(q)) score = 1000 + e.in_degree;
    else if (t.includes(q)) score = 500 + e.in_degree;
    else if (ex.includes(q)) score = 100 + e.in_degree;
    if (score > 0) essayHits.push({ e, score });
  }
  essayHits
    .sort((a, b) => b.score - a.score)
    .slice(0, limits.essays)
    .forEach(({ e }) => {
      items.push({
        key: `essay:${e.id}`,
        kind: 'essay',
        id: e.id,
        title: e.title,
        meta: `${core.sectionById.get(e.section_id)?.name || ''} · ~${e.read_min} min · ${e.suttas.length} suttas`,
      });
    });

  return items;
}
