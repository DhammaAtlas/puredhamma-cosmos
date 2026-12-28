import React, { useEffect, useRef, useState } from 'react';

export default function EssayReader({
  core,
  essayMeta,
  loader,
  parchment,
  onToggleParchment,
  expanded,
  onToggleExpanded,
  onClose,
  onSelectEssay,
  onSelectConcept,
  onSelectSutta,
  onSelectSection,
  canGoBack,
  onBack,
}) {
  const [fullEssay, setFullEssay] = useState(null);
  const [status, setStatus] = useState('idle');
  const [fontScale, setFontScale] = useState(1);
  const [progress, setProgress] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!essayMeta) {
      setFullEssay(null);
      setStatus('idle');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setProgress(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    loader
      .getEssay(essayMeta.id, essayMeta.shard)
      .then((data) => {
        if (!cancelled) {
          setFullEssay(data);
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [essayMeta, loader]);

  function onScroll(e) {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 0);
  }

  function handleBodyClick(e) {
    const link = e.target.closest('a');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    const pdId = link.getAttribute('data-pd-id');
    if (pdId) {
      e.preventDefault();
      onSelectEssay?.(Number(pdId));
    }
  }

  const section = essayMeta ? core.sectionById.get(essayMeta.section_id) : null;
  const parentEssay = essayMeta?.parent_id ? core.essayById.get(essayMeta.parent_id) : null;

  return (
    <aside
      className={`reader-drawer ${parchment ? 'paper' : 'ink'} ${expanded ? 'expanded' : ''}`}
      aria-label={essayMeta ? `Essay reader: ${essayMeta.title}` : 'Essay reader'}
    >
      <div className="reader-progress-track" aria-hidden="true">
        <div className="reader-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <div className="reader-controls">
        <div className="reader-nav-left">
          {canGoBack && (
            <button type="button" onClick={onBack} className="btn-subtle">
              ← Back
            </button>
          )}
          {section && (
            <button
              type="button"
              className="section-pill"
              style={{ borderColor: `${section.color}77` }}
              onClick={() => onSelectSection?.(section.id)}
              title={`Filter Cosmos to ${section.name}`}
            >
              <i className="swatch" style={{ background: section.color }} />
              <span>{section.name}</span>
            </button>
          )}
        </div>
        <div className="reader-nav-right">
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.max(0.85, +(s - 0.1).toFixed(2)))}
            aria-label="Decrease text size"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.min(1.35, +(s + 0.1).toFixed(2)))}
            aria-label="Increase text size"
          >
            A+
          </button>
          <button type="button" aria-pressed={parchment} onClick={onToggleParchment}>
            {parchment ? 'Dark ink' : 'Parchment'}
          </button>
          <button
            type="button"
            className="btn-expand"
            aria-pressed={expanded}
            onClick={onToggleExpanded}
            title={expanded ? 'Return to side panel' : 'Expand distraction-free reader'}
          >
            {expanded ? '⤡' : '⤢'}
          </button>
          <button type="button" onClick={onClose} aria-label="Hide reader to view full Cosmos">
            ×
          </button>
        </div>
      </div>

      <div className="reader-scroll" ref={scrollRef} onScroll={onScroll}>
        {!essayMeta ? (
          <div className="reader-empty">
            <h2>Select a Star in the Cosmos</h2>
            <p>
              Click any luminous star or floating constellation label to read its full cleaned PureDhamma
              essay and explore its Pāli concepts, Tipiṭaka Sutta citations, and cross-links.
            </p>
          </div>
        ) : (
          <div className="reader-content-inner">
            <header className="reader-header">
              {parentEssay && (
                <div className="reader-parent">
                  Parent:{' '}
                  <button type="button" className="link-btn" onClick={() => onSelectEssay?.(parentEssay.id)}>
                    {parentEssay.title}
                  </button>
                </div>
              )}
              <h2>{essayMeta.title}</h2>
              <div className="reader-meta">
                {essayMeta.date && <span>Published {essayMeta.date}</span>}
                {essayMeta.modified && essayMeta.modified !== essayMeta.date && (
                  <span>Revised {essayMeta.modified}</span>
                )}
                <span>{essayMeta.word_count.toLocaleString()} words</span>
                <span>~{essayMeta.read_min} min read</span>
                <span>
                  {essayMeta.in_degree} inbound · {essayMeta.out_degree} outbound
                </span>
                <a href={essayMeta.url} target="_blank" rel="noreferrer">
                  PureDhamma.net ↗
                </a>
              </div>
            </header>

            {(essayMeta.concepts.length > 0 || essayMeta.suttas.length > 0) && (
              <div className="reader-taxonomy">
                {essayMeta.concepts.length > 0 && (
                  <div className="chip-row">
                    <span className="chip-label">Pāli concepts</span>
                    {essayMeta.concepts.slice(0, 8).map((cId) => {
                      const c = core.conceptById.get(cId);
                      if (!c) return null;
                      return (
                        <button
                          key={cId}
                          type="button"
                          className="chip concept"
                          title={`${c.pali} — ${c.en} (click to filter Cosmos)`}
                          onClick={() => onSelectConcept?.(cId)}
                        >
                          {c.pali}
                        </button>
                      );
                    })}
                  </div>
                )}

                {essayMeta.suttas.length > 0 && (
                  <div className="chip-row">
                    <span className="chip-label">Tipiṭaka Suttas</span>
                    {essayMeta.suttas.map((sId) => {
                      const s = core.suttaById.get(sId);
                      if (!s) return null;
                      return (
                        <span key={sId} className="sutta-chip-group">
                          <button
                            type="button"
                            className="chip sutta"
                            title={`Filter Cosmos essays citing ${s.label}`}
                            onClick={() => onSelectSutta?.(sId)}
                          >
                            {s.label}
                          </button>
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            className="chip-ext"
                            title={`Open ${s.label} on SuttaCentral`}
                          >
                            ↗
                          </a>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {status === 'loading' && (
              <p className="reader-status" role="status">
                Loading cleaned essay text…
              </p>
            )}
            {status === 'error' && (
              <p className="reader-status error" role="alert">
                Could not load essay shard. You can still read the original on{' '}
                <a href={essayMeta.url} target="_blank" rel="noreferrer">
                  PureDhamma.net ↗
                </a>
                .
              </p>
            )}

            {status === 'ready' && fullEssay && (
              <>
                {fullEssay.headings?.length > 1 && (
                  <details className="reader-toc">
                    <summary>Jump to section ({fullEssay.headings.length})</summary>
                    <ol>
                      {fullEssay.headings.map((h) => (
                        <li key={h.id} className={`toc-l${h.level}`}>
                          <a href={`#${h.id}`}>{h.text}</a>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}

                <article
                  className="reader-body"
                  style={{ fontSize: `${fontScale}rem` }}
                  onClick={handleBodyClick}
                  dangerouslySetInnerHTML={{
                    __html: fullEssay.html || `<p>${essayMeta.excerpt}</p>`,
                  }}
                />

                <footer className="reader-connections">
                  {fullEssay.outbound_ids?.length > 0 && (
                    <section>
                      <h3>Referenced in this essay ({fullEssay.outbound_ids.length})</h3>
                      <ul>
                        {fullEssay.outbound_ids.map((id) => {
                          const target = core.essayById.get(id);
                          if (!target) return null;
                          return (
                            <li key={id}>
                              <button type="button" onClick={() => onSelectEssay?.(id)}>
                                {target.title}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}

                  {fullEssay.inbound_ids?.length > 0 && (
                    <section>
                      <h3>Essays referencing this page ({fullEssay.inbound_ids.length})</h3>
                      <ul>
                        {fullEssay.inbound_ids.slice(0, 24).map((id) => {
                          const src = core.essayById.get(id);
                          if (!src) return null;
                          return (
                            <li key={id}>
                              <button type="button" onClick={() => onSelectEssay?.(id)}>
                                {src.title}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}
                </footer>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
