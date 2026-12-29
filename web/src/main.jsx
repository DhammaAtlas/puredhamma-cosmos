import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CommandPalette from './command-palette.jsx';
import CosmosGraph from './cosmos-graph.jsx';
import EssayReader from './essay-reader.jsx';
import { filterEssays, foldText } from './graph-model.mjs';
import { createCosmosLoader } from './loader.mjs';
import { STUDY_PATHWAYS } from './pathways.mjs';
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

  const [mode, setMode] = useState(initialParams.get('view') === '2d' ? '2d' : '3d');
  const [showLabels, setShowLabels] = useState(true);
  const [parchment, setParchment] = useState(false);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [readerExpanded, setReaderExpanded] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [lens, setLens] = useState('pathways'); // pathways | topics | concepts | suttas | essays
  const [essaySort, setEssaySort] = useState('cited'); // cited | suttas | newest | words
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

  // Global keyboard shortcuts (/, ⌘K, [, ], P, Esc)
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (inInput) return;

      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === '[') {
        setExplorerOpen((v) => !v);
      } else if (e.key === ']') {
        setReaderOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'p') {
        setParchment((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openExplorerSafe = useCallback(() => {
    setExplorerOpen(true);
    // Keep ample unobstructed sky on screens narrower than 1380px
    if (window.innerWidth < 1380) {
      setReaderOpen(false);
      setReaderExpanded(false);
    }
  }, []);

  const selectEssay = useCallback((nextId) => {
    if (!nextId) return;
    setSelectedEssayId((prev) => {
      if (prev && prev !== nextId) {
        setHistoryStack((h) => [...h.slice(-24), prev]);
      }
      return nextId;
    });
    setReaderOpen(true);
    if (window.innerWidth < 1380) {
      setExplorerOpen(false);
    }
  }, []);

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

  const pickSection = useCallback((id) => {
    setSectionId((prev) => (prev === id ? null : id));
    setLens('topics');
    openExplorerSafe();
  }, [openExplorerSafe]);

  const pickConcept = useCallback((id) => {
    setConceptId((prev) => (prev === id ? null : id));
    setLens('concepts');
    openExplorerSafe();
  }, [openExplorerSafe]);

  const pickSutta = useCallback((id) => {
    setSuttaId((prev) => (prev === id ? null : id));
    setLens('suttas');
    openExplorerSafe();
  }, [openExplorerSafe]);

  const activatePathway = useCallback((pw) => {
    setQuery(pw.query || '');
    setSectionId(pw.sectionId || null);
    setConceptId(pw.conceptId || null);
    setSuttaId(null);
    setLens('essays');
    openExplorerSafe();
  }, [openExplorerSafe]);

  const filtered = useMemo(
    () => filterEssays(core, { query, sectionId, conceptId, suttaId }),
    [core, query, sectionId, conceptId, suttaId]
  );

  const sortedFiltered = useMemo(() => {
    const arr = [...filtered];
    if (essaySort === 'suttas') arr.sort((a, b) => b.suttas.length - a.suttas.length || b.in_degree - a.in_degree);
    else if (essaySort === 'newest') arr.sort((a, b) => (b.modified || b.date).localeCompare(a.modified || a.date));
    else if (essaySort === 'words') arr.sort((a, b) => a.word_count - b.word_count);
    return arr;
  }, [filtered, essaySort]);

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
  const activeFilterCount = [query, sectionId, conceptId, suttaId].filter(Boolean).length;

  // Drawer pixel insets so the 3D/2D camera and bottom HUD stay cleanly inside unobstructed sky
  const isWide = viewportWidth >= 960;
  const leftInset = isWide && explorerOpen ? 372 : 0;
  const rightInset = isWide && readerOpen
    ? (readerExpanded ? Math.min(776, viewportWidth - 24) : Math.min(520, viewportWidth - 24))
    : 0;

  return (
    <div className="observatory-shell">
      {/* Full-viewport 3D/2D Celestial Cosmos Canvas */}
      {core && (
        <CosmosGraph
          core={core}
          filteredEssays={filtered}
          selectedEssayId={selectedEssayId}
          onSelectEssay={selectEssay}
          onSelectConcept={pickConcept}
          onSelectSutta={pickSutta}
          onSelectSection={pickSection}
          mode={mode}
          showLabels={showLabels}
          leftInset={leftInset}
          rightInset={rightInset}
        />
      )}

      {/* Floating Glass Masthead (Stitch Variant 1 — Celestial Observatory) */}
      <header className="masthead">
        <div className="masthead-brand">
          <a href="https://dhamma-atlas-nibbana.web.app/" className="portal-pill" title="Back to DhammaAtlas Portal">
            ☸ DhammaAtlas
          </a>
          <span className="brand-divider" aria-hidden="true" />
          <div className="brand-titles">
            <h1>PureDhamma Cosmos</h1>
            {core && (
              <p className="brand-stats" aria-label="Corpus metrics">
                <span><strong>{core.stats.essays.toLocaleString()}</strong> essays</span>
                <span>·</span>
                <span><strong>{core.stats.internal_links.toLocaleString()}</strong> cross-links</span>
                <span>·</span>
                <span><strong>{core.stats.concepts_matched}</strong> Pāli concepts</span>
                <span>·</span>
                <span><strong>{core.stats.suttas_cited}</strong> Suttas</span>
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          className="command-trigger"
          onClick={() => setPaletteOpen(true)}
          aria-label="Open Command Search"
        >
          <span className="cmd-icon" aria-hidden="true">⌕</span>
          <span className="cmd-placeholder">
            Search Pāli or Sutta (saññā, gandhabba, SN 56.11)…
          </span>
          <kbd>⌘K</kbd>
        </button>

        <div className="masthead-actions">
          <button
            type="button"
            className="btn-explore"
            aria-expanded={explorerOpen}
            aria-pressed={explorerOpen}
            onClick={() => {
              if (!explorerOpen) openExplorerSafe();
              else setExplorerOpen(false);
            }}
          >
            Explore
            {activeFilterCount > 0 && <span className="filter-badge">{activeFilterCount}</span>}
          </button>

          <div className="segmented" role="group" aria-label="Cosmos view mode">
            <button type="button" aria-pressed={mode === '3d'} onClick={() => setMode('3d')}>
              3D
            </button>
            <button type="button" aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>
              2D
            </button>
          </div>

          <button
            type="button"
            aria-pressed={showLabels}
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle topic constellation labels"
          >
            Labels
          </button>

          <button
            type="button"
            className="btn-reader-toggle"
            aria-expanded={readerOpen}
            aria-pressed={readerOpen}
            onClick={() => {
              const next = !readerOpen;
              setReaderOpen(next);
              if (next && viewportWidth < 1380) setExplorerOpen(false);
            }}
          >
            Reader
          </button>
        </div>
      </header>

      {/* Active Filter Ribbon floating neatly beneath Masthead */}
      {core && activeFilterCount > 0 && (
        <div
          className="floating-filter-ribbon"
          style={{
            left: leftInset ? `${leftInset + 18}px` : '18px',
            right: rightInset ? `${rightInset + 18}px` : '18px',
          }}
        >
          <span className="match-count">
            <strong>{filtered.length}</strong> / {core.stats.essays} stars
          </span>
          {query && (
            <button type="button" className="filter-tag" onClick={() => setQuery('')}>
              “{query}” ×
            </button>
          )}
          {activeSection && (
            <button type="button" className="filter-tag" onClick={() => setSectionId(null)}>
              {activeSection.name} ×
            </button>
          )}
          {activeConcept && (
            <span className="filter-tag-group">
              <button type="button" className="filter-tag concept" onClick={() => setConceptId(null)}>
                {activeConcept.pali} ({activeConcept.en}) ×
              </button>
              <a href={activeConcept.dpd_url} target="_blank" rel="noreferrer" className="ext-mini">
                DPD ↗
              </a>
            </span>
          )}
          {activeSutta && (
            <span className="filter-tag-group">
              <button type="button" className="filter-tag sutta" onClick={() => setSuttaId(null)}>
                {activeSutta.label} ({activeSutta.nikaya}) ×
              </button>
              <a href={activeSutta.url} target="_blank" rel="noreferrer" className="ext-mini">
                SuttaCentral ↗
              </a>
            </span>
          )}
          <button type="button" className="btn-clear-mini" onClick={clearFilters}>
            Reset all
          </button>
        </div>
      )}

      {loadError && (
        <div className="floating-status error" role="alert">
          Failed to load PureDhamma Cosmos dataset: {loadError}
        </div>
      )}
      {!core && !loadError && (
        <div className="floating-status" role="status">
          Mapping 855 PureDhamma stars and 6,609 cross-links…
        </div>
      )}

      {/* Left Floating Glass Explorer Drawer */}
      {core && explorerOpen && (
        <aside className="explorer-drawer" aria-label="Explore PureDhamma Cosmos">
          <div className="drawer-header">
            <h2>Explore Corpus</h2>
            <button type="button" onClick={() => setExplorerOpen(false)} aria-label="Close Explorer drawer">
              ×
            </button>
          </div>

          <div className="drawer-search">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter topics, concepts, suttas…"
              aria-label="Filter corpus"
            />
          </div>

          <div className="lens-tabs" role="tablist">
            {[
              ['pathways', 'Pathways'],
              ['topics', `Topics`],
              ['concepts', `Concepts`],
              ['suttas', `Suttas`],
              ['essays', `Essays (${filtered.length})`],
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

          <div className="drawer-scroll">
            {lens === 'pathways' && (
              <div className="lens-stack">
                <p className="lens-intro">
                  Guided entry points into the 855 PureDhamma.net essays. Pick a journey to illuminate its
                  constellation in the Cosmos:
                </p>
                <div className="pathway-list">
                  {STUDY_PATHWAYS.map((pw) => (
                    <button
                      key={pw.id}
                      type="button"
                      className="pathway-card"
                      style={{ '--accent': pw.accent }}
                      onClick={() => activatePathway(pw)}
                    >
                      <strong>{pw.title}</strong>
                      <small>{pw.subtitle}</small>
                    </button>
                  ))}
                </div>
                <h3 className="list-heading">Featured &amp; Most Cited Hubs</h3>
                <ul className="essay-list">
                  {core.essays.slice(0, 12).map((e) => (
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

            {lens === 'topics' && (
              <div className="lens-stack">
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
                  {activeSection ? `${activeSection.name} (${filtered.length})` : `Essays (${filtered.length})`}
                </h3>
                <ul className="essay-list">
                  {sortedFiltered.slice(0, 80).map((e) => (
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
              <div className="lens-stack">
                <div className="concept-grid">
                  {visibleConcepts.slice(0, 120).map((c) => (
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
                      {sortedFiltered.slice(0, 60).map((e) => (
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
              <div className="lens-stack">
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
                  {visibleSuttas.slice(0, 120).map((s) => (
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
                      {sortedFiltered.slice(0, 60).map((e) => (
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

            {lens === 'essays' && (
              <div className="lens-stack">
                <div className="sort-bar">
                  <span>Sort:</span>
                  {[
                    ['cited', 'Most cited'],
                    ['suttas', 'Most Suttas'],
                    ['newest', 'Recently revised'],
                    ['words', 'Quick reads'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={essaySort === k}
                      onClick={() => setEssaySort(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <ul className="essay-list">
                  {sortedFiltered.slice(0, 120).map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        aria-pressed={selectedEssayId === e.id}
                        onClick={() => selectEssay(e.id)}
                      >
                        <span className="essay-title">{e.title}</span>
                        <span className="essay-sub">
                          {core.sectionById.get(e.section_id)?.name} · {e.in_degree} cited · {e.suttas.length} suttas · ~{e.read_min}m
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Right Floating Scholarly Essay Reader Drawer */}
      {core && readerOpen && (
        <EssayReader
          core={core}
          essayMeta={selectedEssayMeta}
          loader={loader}
          parchment={parchment}
          onToggleParchment={() => setParchment((v) => !v)}
          expanded={readerExpanded}
          onToggleExpanded={() => setReaderExpanded((v) => !v)}
          onClose={() => {
            setReaderOpen(false);
            setReaderExpanded(false);
          }}
          onSelectEssay={selectEssay}
          onSelectConcept={pickConcept}
          onSelectSutta={pickSutta}
          onSelectSection={pickSection}
          canGoBack={historyStack.length > 0}
          onBack={goBack}
        />
      )}

      {/* Spotlight Command Palette (⌘K / /) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        core={core}
        initialQuery={query}
        onPickEssay={(id) => selectEssay(id)}
        onPickConcept={(id) => pickConcept(id)}
        onPickSutta={(id) => pickSutta(id)}
        onPickSection={(id) => pickSection(id)}
      />
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
