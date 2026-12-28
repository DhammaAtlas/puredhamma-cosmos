import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDY_PATHWAYS, searchUniverse } from './pathways.mjs';

const mockCore = {
  featured_essay_id: 10519,
  sections: [
    { id: 'paticca-samuppada', name: 'Paṭicca Samuppāda', color: '#c4a6ec', count: 78 },
  ],
  concepts: [
    { id: 'sanna', pali: 'saññā', en: 'Perception', essay_count: 342 },
    { id: 'gandhabba', pali: 'gandhabba', en: 'Mental body', essay_count: 180 },
  ],
  suttas: [
    { id: 'sn56.11', label: 'SN 56.11', nikaya: 'SN', essay_count: 33 },
  ],
  essays: [
    {
      id: 10519,
      title: 'Saññā – What It Really Means',
      excerpt: 'Perception in Buddha Dhamma',
      section_id: 'paticca-samuppada',
      in_degree: 25,
      read_min: 14,
      suttas: ['sn56.11'],
    },
  ],
  essayById: new Map(),
  sectionById: new Map(),
};
mockCore.essays.forEach((e) => mockCore.essayById.set(e.id, e));
mockCore.sections.forEach((s) => mockCore.sectionById.set(s.id, s));

test('STUDY_PATHWAYS defines curated non-empty study journeys', () => {
  assert.ok(STUDY_PATHWAYS.length >= 6);
  assert.ok(STUDY_PATHWAYS.every((p) => p.id && p.title && p.subtitle));
});

test('searchUniverse returns grouped matches for diacritic-free Pali and sutta codes', () => {
  const def = searchUniverse(mockCore, '');
  assert.ok(def.some((r) => r.kind === 'essay' && r.id === 10519));

  const sannaHits = searchUniverse(mockCore, 'sanna');
  assert.ok(sannaHits.some((r) => r.kind === 'concept' && r.id === 'sanna'));
  assert.ok(sannaHits.some((r) => r.kind === 'essay' && r.id === 10519));

  const suttaHits = searchUniverse(mockCore, 'sn 56.11');
  assert.ok(suttaHits.some((r) => r.kind === 'sutta' && r.id === 'sn56.11'));
});
