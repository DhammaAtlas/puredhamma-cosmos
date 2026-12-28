import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFocusNeighborhood,
  filterEssays,
  foldText,
  projectTo2D,
  starRadius,
} from './graph-model.mjs';

const mockCore = {
  essays: [
    {
      id: 1,
      title: 'Saññā – What It Really Means',
      excerpt: 'Perception in Buddha Dhamma',
      section_id: 'dhamma-essentials',
      concepts: ['sanna', 'sankhara'],
      suttas: ['sn22.95'],
      pagerank: 0.01,
      pos: [1, 2, 3],
    },
    {
      id: 2,
      title: 'Paṭicca Samuppāda Cycles',
      excerpt: 'Dependent origination cycles',
      section_id: 'paticca-samuppada',
      concepts: ['paticca_samuppada'],
      suttas: ['sn12.2'],
      pagerank: 0.005,
      pos: [-2, 1, 0],
    },
  ],
  edges: [[1, 2]],
  essayById: new Map(),
  conceptById: new Map([
    ['sanna', { id: 'sanna', pali: 'saññā', en: 'Perception' }],
    ['sankhara', { id: 'sankhara', pali: 'saṅkhāra', en: 'Formations' }],
    ['paticca_samuppada', { id: 'paticca_samuppada', pali: 'paṭicca samuppāda', en: 'Dependent Origination' }],
  ]),
  suttaById: new Map([
    ['sn22.95', { id: 'sn22.95', label: 'SN 22.95', nikaya: 'SN', essays: [1] }],
    ['sn12.2', { id: 'sn12.2', label: 'SN 12.2', nikaya: 'SN', essays: [2] }],
  ]),
  outboundById: new Map([[1, [2]], [2, []]]),
  inboundById: new Map([[1, []], [2, [1]]]),
};
mockCore.essays.forEach((e) => mockCore.essayById.set(e.id, e));

test('foldText removes diacritics', () => {
  assert.equal(foldText('Saññā'), 'sanna');
});

test('filterEssays matches diacritic-folded queries, sections, concepts, and suttas', () => {
  assert.equal(filterEssays(mockCore, { query: 'sanna' }).length, 1);
  assert.equal(filterEssays(mockCore, { query: 'SN 12.2' })[0].id, 2);
  assert.equal(filterEssays(mockCore, { sectionId: 'paticca-samuppada' }).length, 1);
  assert.equal(filterEssays(mockCore, { conceptId: 'sankhara' })[0].id, 1);
  assert.equal(filterEssays(mockCore, { suttaId: 'sn22.95' })[0].id, 1);
});

test('buildFocusNeighborhood builds edges and concept/sutta satellites', () => {
  const n = buildFocusNeighborhood(mockCore, 1, new Set([1, 2]));
  assert.ok(n.outboundIds.has(2));
  assert.equal(n.activeEdges.length, 1);
  assert.equal(n.satellites.length, 3); // 2 concepts + 1 sutta
});

test('projectTo2D and starRadius return finite coordinates and positive radius', () => {
  const p = projectTo2D([1, 2, 3]);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(starRadius(mockCore.essays[0], 0.01) > starRadius(mockCore.essays[1], 0.01));
});
