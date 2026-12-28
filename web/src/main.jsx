import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CosmosGraph from './cosmos-graph.jsx';
import EssayReader from './essay-reader.jsx';
import { filterEssays, foldText } from './graph-model.mjs';
import { createCosmosLoader } from './loader.mjs';
import './style.css';

const loader = createCosmosLoader('./data');

function syncUrl(params) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === '') url.searchParams.delete(k);
    else url.searchParams.set(k, String(v));
  }
  window.history.replaceState(null, '', url);
}

function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);

  const [core, setCore] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [lens, setLens] = useState('topics'); // topics | concepts | suttas | hubs
  const [mode, setMode] = useState(initialParams.get('view') === '2d' ? '2d' : '3d');
  const [parchment, setParchment] = useState(false);

  const [query, setQuery] = useState(initialParams.get('q') || '');
  const [sectionId, setSectionId] = useState(initialParams.get('section') || null);
  const [conceptId, setConceptId] = useState(initialParams.get('concept') || null);
  const [suttaId, setSuttaId] = useState(initialParams.get('sutta') || null);
  const [nikayaFilter, setNikayaFilter] = useState('ALL');

  const [selectedEssayId, setSelectedEssayId] = useState(
    initialParams.get('essay') ? Number(initialParams.get('essay')) : null
  );
  const [historyStack, setHistoryStack] = useState([]);

  useEffect(() => {
    loader
      .getCore()
      .then((data) => {
        setCore(data);
        setSelectedEssayId((prev) =>
          prev && data.essayById.has(prev) ? prev : data.featured_essay_id
        );
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  useEffect(() => {
    syncUrl({
      essay: selectedEssayId,
      section: sectionId,
      concept: conceptId,
      sutta: suttaId,
      q: query || null,
      view: mode === '2d' ? '2d' : null,
    });
  }, [selectedEssayId, sectionId, conceptId, suttaId, query, mode]);

  const selectEssay = useCallback(
    (nextId) => {
      if (!nextId) return;
      setSelectedEssayId((prev) => {
        if (prev && prev !== nextId) {
          setHistoryStack((h) => [...h.slice(-24), prev]);
        }
        return nextId;
      });
    },
    []
  );

  const goBack = useCallback(() => {
    setHistoryStack((h) => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setSelectedEssayId(prev);
      return h.slice(0, -1);
    });
  }, []);

  const clearFilters = useCallback(() => {
    setQuery('');
    setSectionId(null);
    setConceptId(null);
    setSuttaId(null);
  }, []);

  const filtered = useMemo(
    () => filterEssays(core, { query, sectionId, conceptId, suttaId }),
    [core, query, sectionId, conceptId, suttaId]
  );

  const visibleConcepts = useMemo(() => {
    if (!core) return [];
    const q = foldText(query);
    return core.concepts.filter(
      (c) => !q || foldText(c.pali).includes(q) || foldText(c.en).includes(q) || foldText(c.id).includes(q)
    );
  }, [core, query]);

  const visibleSuttas = useMemo(() => {
    if (!core) return [];
    const q = foldText(query);
    return core.suttas.filter((s) => {
      if (nikayaFilter !== 'ALL' && s.nikaya !== nikayaFilter) return false;
      if (!q) return true;
      return foldText(s.label).includes(q) || foldText(s.id).includes(q) || foldText(s.nikaya).includes(q);
    });
  }, [core, query, nikayaFilter]);

  const selectedEssayMeta = core && selectedEssayId ? core.essayById.get(selectedEssayId) : null;
  const activeSection = core && sectionId ? core.sectionById.get(sectionId) : null;
  const activeConcept = core && conceptId ? core.conceptById.get(conceptId) : null;
  const activeSutta = core && suttaId ? core.suttaById.get(suttaId) : null;
  const hasFilters = Boolean(query || sectionId || conceptId || suttaId);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand">
          <p className="eyebrow">
            <a href="https://dhamma-atlas-nibbana.web.app/" className="portal-back">
              ☸ DhammaAtlas
            </a>{' '}
            · English Exposition Knowledge Graph
          </p>
          <h1>PureDhamma Cosmos</h1>
          <p className="subtitle">
            Interactive 3D/2D constellation and full scholarly reader for{' '}
            <a href="https://puredhamma.net/" target="_blank" rel="noreferrer">
              PureDhamma.net
            </a>
            , cross-linked with Pāli concepts and Tipiṭaka Suttas.
          </p>
        </div>

        {core && (
          <dl className="stats-strip" aria-label="Corpus metrics">
            <div>
              <dt>Essays</dt>
              <dd>{core.stats.essays.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Cross-links</dt>
              <dd>{core.stats.internal_links.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Pāli concepts</dt>
              <dd>{core.stats.concepts_matched}</dd>
            </div>
            <div>
              <dt>Tipiṭaka Suttas</dt>
              <dd>{core.stats.suttas_cited}</dd>
            </div>
          </dl>
        )}
      </header>

      {loadError && (
        <div className="error-banner" role="alert">
          Failed to load PureDhamma Cosmos dataset: {loadError}
        </div>
      )}

      {!core && !loadError && <p className="loading-banner" role="status">Mapping PureDhamma Cosmos…</p>}

      {core && (
        <main className="cosmos-layout">
          {/* Left Column: 3D/2D Cosmos + Search + Multi-lens Browser */}
          <div className="explore-column">
            <CosmosGraph
              core={core}
              filteredEssays={filtered}
              selectedEssayId={selectedEssayId}
              onSelectEssay={selectEssay}
              onSelectConcept={(cId) => {
                setConceptId((prev) => (prev === cId ? null : cId));
                setLens('concepts');
              }}
              onSelectSutta={(sId) => {
                setSuttaId((prev) => (prev === sId ? null : sId));
                setLens('suttas');
              }}
              onSelectSection={(secId) => {
                setSectionId((prev) => (prev === secId ? null : secId));
                setLens('topics');
              }}
              mode={mode}
              onModeChange={setMode}
            />

            {/* Search & Active Filter Pills */}
            <section className="explorer-card" aria-label="Search and filter PureDhamma essays">
              <div className="search-row">
                <label className="search-field">
                  <span className="sr-only">Search essays, Pāli terms, or Sutta IDs</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search 855 essays, Pāli terms (saññā, gandhabba, paṭicca…), or Suttas (SN 56.11, MN 148…)"
                  />
                </label>
                {hasFilters && (
                  <button type="button" className="btn-clear" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>

              {hasFilters && (
                <div className="active-filters">
                  <span className="match-count">
                    Showing <strong>{filtered.length}</strong> of {core.stats.essays} essays
                  </span>
                  {activeSection && (
                    <button type="button" className="filter-tag" onClick={() => setSectionId(null)}>
                      Topic: {activeSection.name} ×
                    </button>
                  )}
                  {activeConcept && (
                    <span className="filter-tag-group">
                      <button type="button" className="filter-tag concept" onClick={() => setConceptId(null)}>
                        Concept: {activeConcept.pali} ({activeConcept.en}) ×
                      </button>
                      <a href={activeConcept.dpd_url} target="_blank" rel="noreferrer" className="dpd-link">
                        DPD ↗
                      </a>
                    </span>
                  )}
                  {activeSutta && (
                    <span className="filter-tag-group">
                      <button type="button" className="filter-tag sutta" onClick={() => setSuttaId(null)}>
                        Sutta: {activeSutta.label} ({activeSutta.nikaya}) ×
                      </button>
                      <a href={activeSutta.url} target="_blank" rel="noreferrer" className="dpd-link">
                        SuttaCentral ↗
                      </a>
                    </span>
                  )}
                </div>
              )}

              {/* Lens Tabs */}
              <div className="lens-tabs" role="tablist">
                {[
                  ['topics', `Topics (${core.sections.length})`],
                  ['concepts', `Pāli Concepts (${core.concepts.length})`],
                  ['suttas', `Tipiṭaka Suttas (${core.suttas.length})`],
                  ['hubs', `Essays (${filtered.length})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={lens === key}
                    onClick={() => setLens(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {lens === 'topics' && (
                <div className="lens-body">
                  <div className="topic-grid">
                    {core.sections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        className="topic-chip"
                        aria-pressed={sectionId === sec.id}
                        onClick={() => setSectionId((prev) => (prev === sec.id ? null : sec.id))}
                      >
                        <i className="swatch" style={{ background: sec.color }} />
                        <span>{sec.name}</span>
                        <small>{sec.count}</small>
                      </button>
                    ))}
                  </div>
                  <h3 className="list-heading">
                    {activeSection ? `${activeSection.name} essays` : 'Top connected essays'} ({filtered.length})
                  </h3>
                  <ul className="essay-list">
                    {filtered.slice(0, 60).map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          aria-pressed={selectedEssayId === e.id}
                          onClick={() => selectEssay(e.id)}
                        >
                          <span className="essay-title">{e.title}</span>
                          <span className="essay-sub">
                            {e.in_degree} cited · {e.suttas.length} suttas · ~{e.read_min}m
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {lens === 'concepts' && (
                <div className="lens-body">
                  <div className="concept-grid">
                    {visibleConcepts.slice(0, 90).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="concept-card"
                        aria-pressed={conceptId === c.id}
                        onClick={() => setConceptId((prev) => (prev === c.id ? null : c.id))}
                      >
                        <div>
                          <strong>{c.pali}</strong>
                          <small>{c.en}</small>
                        </div>
                        <span className="count-badge">{c.essay_count}</span>
                      </button>
                    ))}
                  </div>
                  {conceptId && (
                    <>
                      <h3 className="list-heading">
                        Essays discussing {activeConcept?.pali} ({filtered.length})
                      </h3>
                      <ul className="essay-list">
                        {filtered.slice(0, 50).map((e) => (
                          <li key={e.id}>
                            <button
                              type="button"
                              aria-pressed={selectedEssayId === e.id}
                              onClick={() => selectEssay(e.id)}
                            >
                              <span className="essay-title">{e.title}</span>
                              <span className="essay-sub">{core.sectionById.get(e.section_id)?.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {lens === 'suttas' && (
                <div className="lens-body">
                  <div className="nikaya-bar">
                    {['ALL', 'DN', 'MN', 'SN', 'AN', 'KN', 'Abhidhamma'].map((nk) => (
                      <button
                        key={nk}
                        type="button"
                        aria-pressed={nikayaFilter === nk}
                        onClick={() => setNikayaFilter(nk)}
                      >
                        {nk}
                        {nk !== 'ALL' && core.stats.nikaya_counts[nk] ? ` (${core.stats.nikaya_counts[nk]})` : ''}
                      </button>
                    ))}
                  </div>
                  <div className="sutta-grid">
                    {visibleSuttas.slice(0, 96).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="sutta-card"
                        aria-pressed={suttaId === s.id}
                        onClick={() => setSuttaId((prev) => (prev === s.id ? null : s.id))}
                      >
                        <span>{s.label}</span>
                        <small>{s.essay_count}</small>
                      </button>
                    ))}
                  </div>
                  {suttaId && (
                    <>
                      <h3 className="list-heading">
                        Essays citing {activeSutta?.label} ({filtered.length})
                      </h3>
                      <ul className="essay-list">
                        {filtered.slice(0, 50).map((e) => (
                          <li key={e.id}>
                            <button
                              type="button"
                              aria-pressed={selectedEssayId === e.id}
                              onClick={() => selectEssay(e.id)}
                            >
                              <span className="essay-title">{e.title}</span>
                              <span className="essay-sub">{core.sectionById.get(e.section_id)?.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {lens === 'hubs' && (
                <div className="lens-body">
                  <ul className="essay-list tall">
                    {filtered.slice(0, 120).map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          aria-pressed={selectedEssayId === e.id}
                          onClick={() => selectEssay(e.id)}
                        >
                          <span className="essay-title">{e.title}</span>
                          <span className="essay-sub">
                            {core.sectionById.get(e.section_id)?.name} · {e.in_degree} inbound ·{' '}
                            {e.out_degree} outbound · {e.word_count.toLocaleString()} words
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Full Cleaned Essay Reader */}
          <EssayReader
            core={core}
            essayMeta={selectedEssayMeta}
            loader={loader}
            parchment={parchment}
            onToggleParchment={() => setParchment((v) => !v)}
            onSelectEssay={selectEssay}
            onSelectConcept={(cId) => {
              setConceptId(cId);
              setLens('concepts');
            }}
            onSelectSutta={(sId) => {
              setSuttaId(sId);
              setLens('suttas');
            }}
            onSelectSection={(secId) => {
              setSectionId(secId);
              setLens('topics');
            }}
            canGoBack={historyStack.length > 0}
            onBack={goBack}
          />
        </main>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
