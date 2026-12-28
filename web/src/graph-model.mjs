/**
 * Pure graph filtering, search, neighborhood, and 2D/3D projection helpers
 * for PureDhamma Cosmos.
 */

export function foldText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filter essays by optional query, section, concept, and sutta.
 */
export function filterEssays(core, { query = '', sectionId = null, conceptId = null, suttaId = null } = {}) {
  if (!core?.essays) return [];
  const q = foldText(query);
  const suttaEssaySet = suttaId ? new Set(core.suttaById.get(suttaId)?.essays || []) : null;

  return core.essays.filter((e) => {
    if (sectionId && e.section_id !== sectionId) return false;
    if (conceptId && !e.concepts.includes(conceptId)) return false;
    if (suttaEssaySet && !suttaEssaySet.has(e.id)) return false;
    if (!q) return true;

    if (foldText(e.title).includes(q)) return true;
    if (foldText(e.excerpt).includes(q)) return true;
    if (foldText(e.section_id).includes(q)) return true;
    if (e.concepts.some((cId) => {
      const c = core.conceptById.get(cId);
      return c && (foldText(c.pali).includes(q) || foldText(c.en).includes(q) || foldText(c.id).includes(q));
    })) {
      return true;
    }
    if (e.suttas.some((sId) => {
      const s = core.suttaById.get(sId);
      return foldText(sId).includes(q) || (s && foldText(s.label).includes(q));
    })) {
      return true;
    }
    return false;
  });
}

/**
 * Compute active edges and orbital satellite nodes (concepts + suttas)
 * for the currently selected essay, or section-level links when filtering.
 */
export function buildFocusNeighborhood(core, selectedEssayId, filteredIds) {
  if (!core) {
    return {
      outboundIds: new Set(),
      inboundIds: new Set(),
      activeEdges: [],
      satellites: [],
    };
  }

  const outboundIds = new Set();
  const inboundIds = new Set();
  const activeEdges = [];
  const satellites = [];

  if (selectedEssayId && core.essayById.has(selectedEssayId)) {
    const essay = core.essayById.get(selectedEssayId);
    const outList = core.outboundById.get(selectedEssayId) || [];
    const inList = core.inboundById.get(selectedEssayId) || [];

    for (const dst of outList) {
      outboundIds.add(dst);
      activeEdges.push({ source: selectedEssayId, target: dst, kind: 'outbound' });
    }
    for (const src of inList) {
      inboundIds.add(src);
      activeEdges.push({ source: src, target: selectedEssayId, kind: 'inbound' });
    }

    // Place top concepts and cited suttas as orbital satellites around the selected essay
    const [ex, ey, ez] = essay.pos;
    const topConcepts = essay.concepts.slice(0, 6);
    const topSuttas = essay.suttas.slice(0, 6);
    const totalSat = topConcepts.length + topSuttas.length;

    topConcepts.forEach((cId, i) => {
      const c = core.conceptById.get(cId);
      if (!c) return;
      const angle = (i / Math.max(1, totalSat)) * Math.PI * 2;
      const r = 3.0;
      satellites.push({
        id: `concept:${cId}`,
        kind: 'concept',
        refId: cId,
        label: c.pali,
        sublabel: c.en,
        pos: [
          round3(ex + Math.cos(angle) * r),
          round3(ey + 1.85),
          round3(ez + Math.sin(angle) * r),
        ],
      });
    });

    topSuttas.forEach((sId, i) => {
      const s = core.suttaById.get(sId);
      if (!s) return;
      const angle = ((i + topConcepts.length) / Math.max(1, totalSat)) * Math.PI * 2;
      const r = 3.2;
      satellites.push({
        id: `sutta:${sId}`,
        kind: 'sutta',
        refId: sId,
        label: s.label,
        sublabel: s.nikaya,
        pos: [
          round3(ex + Math.cos(angle) * r),
          round3(ey - 1.85),
          round3(ez + Math.sin(angle) * r),
        ],
      });
    });
  } else if (filteredIds && filteredIds.size > 0 && filteredIds.size <= 120) {
    // When exploring a focused topic/concept/sutta constellation, show internal cross-links within it
    let count = 0;
    for (const [src, dst] of core.edges) {
      if (filteredIds.has(src) && filteredIds.has(dst)) {
        activeEdges.push({ source: src, target: dst, kind: 'cluster' });
        count++;
        if (count >= 260) break;
      }
    }
  }

  return { outboundIds, inboundIds, activeEdges, satellites };
}

/**
 * Deterministic 2D projection of 3D coordinates for the interactive 2D SVG map.
 */
export function projectTo2D(pos, width = 920, height = 560, yaw = 0.45, pitch = 0.28) {
  const [x, y, z] = pos;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;

  const scale = Math.min(width, height) / 31;
  const persp = 36 / (36 - z2 * 0.65);
  return {
    x: width / 2 + x1 * scale * persp,
    y: height / 2 - y2 * scale * persp,
    depth: z2,
    persp,
  };
}

/**
 * Compute star visual radius based on PageRank and degree.
 */
export function starRadius(essay, maxPageRank = 0.01) {
  const norm = Math.sqrt(Math.max(0, (essay.pagerank || 0) / Math.max(1e-6, maxPageRank)));
  return 0.14 + norm * 0.24;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}
