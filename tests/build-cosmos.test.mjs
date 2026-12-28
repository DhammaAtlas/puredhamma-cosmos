import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanEssayHtml,
  classifyNikaya,
  decodeHtmlEntities,
  foldDiacritics,
  formatSuttaLabel,
  normalizePureDhammaUrl,
  parseSuttaCentralId,
} from '../scripts/build-cosmos.mjs';

test('decodeHtmlEntities decodes numeric and named entities', () => {
  assert.equal(decodeHtmlEntities('Sa&#241;&#241;&#257; &#8211; &#8220;Test&#8221; &amp; More'), 'Saññā – “Test” & More');
});

test('foldDiacritics normalizes Pali diacritics', () => {
  assert.equal(foldDiacritics('Paṭicca Samuppāda — Saññā'), 'paticca samuppada — sanna');
});

test('normalizePureDhammaUrl handles trailing slash and domain', () => {
  assert.equal(normalizePureDhammaUrl('https://puredhamma.net/'), '/');
  assert.equal(normalizePureDhammaUrl('https://puredhamma.net/dhamma/test-page/'), '/dhamma/test-page');
  assert.equal(normalizePureDhammaUrl('https://suttacentral.net/mn10'), null);
});

test('parseSuttaCentralId, formatSuttaLabel, and classifyNikaya work across Nikayas', () => {
  assert.equal(parseSuttaCentralId('https://suttacentral.net/an6.63/en/sujato#8.10'), 'an6.63');
  assert.equal(parseSuttaCentralId('https://suttacentral.net/sn56.11/pli/ms'), 'sn56.11');
  assert.equal(parseSuttaCentralId('https://puredhamma.net/dhamma/'), null);

  assert.equal(formatSuttaLabel('an6.63'), 'AN 6.63');
  assert.equal(formatSuttaLabel('dhp1-20'), 'Dhp 1-20');
  assert.equal(classifyNikaya('an6.63'), 'AN');
  assert.equal(classifyNikaya('dhp1-20'), 'KN');
  assert.equal(classifyNikaya('vb6'), 'Abhidhamma');
});

test('cleanEssayHtml strips scripts/styles and annotates internal & sutta links', () => {
  const urlMap = new Map([['/dhamma/target', 42]]);
  const raw = `
    <h2>Overview</h2>
    <p style="color:red">Read <a href="https://puredhamma.net/dhamma/target/">Target</a> and
    <a href="https://suttacentral.net/mn118/en/sujato">MN 118</a>.</p>
    <script>alert("xss")</script>
  `;
  const { html, headings } = cleanEssayHtml(raw, urlMap);
  assert.equal(headings.length, 1);
  assert.equal(headings[0].text, 'Overview');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('style='));
  assert.ok(html.includes('data-pd-id="42"'));
  assert.ok(html.includes('data-sutta-id="mn118"'));
});
