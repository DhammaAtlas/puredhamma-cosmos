import React, { useEffect, useMemo, useRef, useState } from 'react';
import { searchUniverse } from './pathways.mjs';

const KIND_LABELS = {
  essay: 'Essay',
  concept: 'Pāli Concept',
  sutta: 'Tipiṭaka Sutta',
  section: 'Topic Cluster',
};

export default function CommandPalette({
  open,
  onClose,
  core,
  initialQuery = '',
  onPickEssay,
  onPickConcept,
  onPickSutta,
  onPickSection,
}) {
  const [input, setInput] = useState(initialQuery);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setInput(initialQuery);
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, initialQuery]);

  const results = useMemo(() => searchUniverse(core, input), [core, input]);

  useEffect(() => {
    setActiveIdx(0);
  }, [input]);

  if (!open) return null;

  function choose(item) {
    if (!item) return;
    if (item.kind === 'essay') onPickEssay?.(item.id);
    else if (item.kind === 'concept') onPickConcept?.(item.id);
    else if (item.kind === 'sutta') onPickSutta?.(item.id);
    else if (item.kind === 'section') onPickSection?.(item.id);
    onClose?.();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      choose(results[activeIdx]);
    }
  }

  return (
    <div
      className="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Search PureDhamma Cosmos"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="palette-dialog" onKeyDown={onKeyDown}>
        <div className="palette-input-row">
          <span className="palette-icon" aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Jump to any essay, Pāli concept (saññā, gandhabba), Sutta (SN 56.11), or topic…"
            aria-label="Search PureDhamma Cosmos"
          />
          <button type="button" className="palette-close" onClick={onClose} aria-label="Close search">
            Esc
          </button>
        </div>

        <ul className="palette-results" role="listbox">
          {results.length === 0 ? (
            <li className="palette-empty">
              No matches for “{input}”. Try diacritic-free Pāli terms like <code>sanna</code>,{' '}
              <code>paticca</code>, or sutta codes like <code>MN 148</code>.
            </li>
          ) : (
            results.map((item, idx) => (
              <li key={item.key} role="option" aria-selected={idx === activeIdx}>
                <button
                  type="button"
                  className={idx === activeIdx ? 'active' : undefined}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => choose(item)}
                >
                  <span className={`palette-kind ${item.kind}`}>
                    {KIND_LABELS[item.kind]}
                  </span>
                  <span className="palette-main">
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                  </span>
                  <span className="palette-go" aria-hidden="true">↵</span>
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="palette-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open in Cosmos</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
