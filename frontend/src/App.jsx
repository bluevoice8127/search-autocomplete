import { useState, useEffect, useRef, useCallback } from "react";

// ─── Custom hook: useDebounce ─────────────────────────────────────────────────
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

// ─── Highlight matching prefix ────────────────────────────────────────────────
function HighlightedWord({ word, prefix }) {
  if (!prefix || !word.toLowerCase().startsWith(prefix.toLowerCase())) {
    return <span>{word}</span>;
  }
  return (
    <span>
      <strong className="highlight">{word.slice(0, prefix.length)}</strong>
      {word.slice(prefix.length)}
    </span>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [query, setQuery]               = useState("");
  const [suggestions, setSuggestions]   = useState([]);
  const [meta, setMeta]                 = useState(null);
  const [isOpen, setIsOpen]             = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [activeIndex, setActiveIndex]   = useState(-1);
  const [selectedWord, setSelectedWord] = useState(null);
  const [error, setError]               = useState(null);

  const inputRef    = useRef(null);
  const dropdownRef = useRef(null);
  const debouncedQuery = useDebounce(query, 300);

  const fetchSuggestions = useCallback(async (prefix) => {
    if (!prefix.trim()) {
      setSuggestions([]); setMeta(null); setIsOpen(false); return;
    }
    setIsLoading(true); setError(null);
    try {
      const res = await fetch(
        `http://localhost:5000/api/suggest?q=${encodeURIComponent(prefix)}&limit=10`
      );
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data = await res.json();
      setSuggestions(data.suggestions || []);
      setMeta(data.meta || null);
      setIsOpen((data.suggestions || []).length > 0);
      setActiveIndex(-1);
    } catch {
      setError("Could not reach the server. Is the backend running?");
      setSuggestions([]); setIsOpen(false);
    } finally { setIsLoading(false); }
  }, []);

  useEffect(() => { fetchSuggestions(debouncedQuery); }, [debouncedQuery, fetchSuggestions]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        inputRef.current && !inputRef.current.contains(e.target)
      ) setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleKeyDown(e) {
    if (!isOpen) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, -1)); }
    else if (e.key === "Enter" && activeIndex >= 0) { e.preventDefault(); selectWord(suggestions[activeIndex]); }
    else if (e.key === "Escape") { setIsOpen(false); setActiveIndex(-1); }
  }

  function selectWord(word) {
    setQuery(word); setSelectedWord(word); setIsOpen(false); setActiveIndex(-1);
    inputRef.current?.focus();
  }

  return (
    <div className="app">
      <div className="container">

        {/* ── Header ─────────────────────────────────────────────────── */}
        <header>
          <div className="badge">DSA PROJECT</div>
          <h1>Trie Autocomplete</h1>
          <p className="subtitle">
            Prefix tree search &mdash; O(L) lookup, 0 database calls per keystroke
          </p>
        </header>

        {/* ── Search Box ─────────────────────────────────────────────── */}
        <div className="search-wrapper">
          <div className="search-box">
            <span className="search-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
              </svg>
            </span>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setSelectedWord(null); }}
              onKeyDown={handleKeyDown}
              onFocus={() => suggestions.length > 0 && setIsOpen(true)}
              placeholder='Start typing… e.g. "algo", "react", "tree"'
              autoComplete="off"
              spellCheck={false}
              aria-label="Search"
              aria-autocomplete="list"
              aria-expanded={isOpen}
            />
            {isLoading && <div className="spinner" />}
            {!isLoading && query && (
              <button
                className="clear-btn"
                onClick={() => { setQuery(""); setSelectedWord(null); setSuggestions([]); setIsOpen(false); inputRef.current?.focus(); }}
                aria-label="Clear"
              >×</button>
            )}
          </div>

          {/* Debounce indicator */}
          {query && query !== debouncedQuery && (
            <div className="debounce-hint">
              <span className="dot pulsing" /> debouncing… waiting 300ms
            </div>
          )}
          {query && query === debouncedQuery && !isLoading && (
            <div className="debounce-hint ready">
              <span className="dot" /> query sent to Trie
            </div>
          )}

          {/* Dropdown */}
          {isOpen && (
            <ul className="dropdown" ref={dropdownRef} role="listbox">
              {suggestions.map((word, i) => (
                <li
                  key={word}
                  className={`suggestion-item ${i === activeIndex ? "active" : ""}`}
                  onMouseDown={() => selectWord(word)}
                  onMouseEnter={() => setActiveIndex(i)}
                  role="option"
                  aria-selected={i === activeIndex}
                >
                  <HighlightedWord word={word} prefix={debouncedQuery} />
                  <span className="arrow">↵</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Error */}
        {error && <div className="error-banner">{error}</div>}

        {/* Stats */}
        {meta && (
          <div className="stats-grid">
            <div className="stat">
              <div className="stat-val">{meta.count}</div>
              <div className="stat-lbl">suggestions</div>
            </div>
            <div className="stat">
              <div className="stat-val">{meta.lookupTimeMs}ms</div>
              <div className="stat-lbl">lookup time</div>
            </div>
            <div className="stat">
              <div className="stat-val">{meta.wordsIndexed?.toLocaleString()}</div>
              <div className="stat-lbl">words indexed</div>
            </div>
            <div className="stat">
              <div className="stat-val">{meta.trieNodes?.toLocaleString()}</div>
              <div className="stat-lbl">trie nodes</div>
            </div>
          </div>
        )}

        {/* Selected word */}
        {selectedWord && (
          <div className="selected-word">
            Selected: <strong>{selectedWord}</strong>
          </div>
        )}

        {/* ── DSA Info Panel ──────────────────────────────────────────── */}
        <div className="info-panel">
          <div className="info-row">
            <div className="info-card trie">
              <div className="info-title">Trie Search</div>
              <div className="complexity">O(L)</div>
              <div className="info-desc">L = prefix length. Traverses exactly L nodes, then DFS collects results.</div>
            </div>
            <div className="info-card array">
              <div className="info-title">Array Search</div>
              <div className="complexity">O(N × L)</div>
              <div className="info-desc">N = total words. Must check every word against the prefix string.</div>
            </div>
          </div>
          <div className="debounce-info">
            <strong>Debouncing</strong> — The frontend waits 300ms after each keystroke before hitting the API.
            Typing "react" fires only <em>1 request</em>, not 5.
          </div>
        </div>

      </div>
    </div>
  );
}
