# Real-Time Trie Autocomplete — College Viva Project

A full-stack autocomplete system built on a **Trie (Prefix Tree)** data structure.

## Architecture

```
┌─────────────────┐         ┌──────────────────────┐        ┌──────────────┐
│  React Frontend │─────────│  Express Backend      │──────→ │  MongoDB     │
│                 │  HTTP   │                       │  once  │              │
│  - Search input │  GET    │  - Trie (in-memory)   │  on    │  words       │
│  - Debounce     │ /api/   │  - insert()           │  boot  │  collection  │
│  - Dropdown     │ suggest │  - getSuggestions()   │        │              │
│  - Highlighting │         │  - O(L) per request   │        │              │
└─────────────────┘         └──────────────────────┘        └──────────────┘
```

**Key design decision**: Words are loaded from MongoDB into the Trie **once at startup**.
Every search request hits only the Trie (in RAM) — no database call per keystroke.

---

## Setup & Run

### Prerequisites
- Node.js v18+
- MongoDB (local or Atlas URI)

### Backend

```bash
cd backend
npm install
node server.js
# Server starts on http://localhost:5000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# App opens on http://localhost:3000
```

### Adding more words to MongoDB

```javascript
// In MongoDB shell or Compass:
use autocomplete_db
db.words.insertMany([
  { word: "supercalifragilistic" },
  { word: "algorithm" },
  // ... up to millions of words
])
```

The Trie reloads on next server restart.

---

## API

### `GET /api/suggest?q=<prefix>&limit=10`

```json
{
  "query": "algo",
  "suggestions": ["algorithm", "allocate", "allow", "almost"],
  "meta": {
    "count": 4,
    "lookupTimeMs": "0.041",
    "trieNodes": 4821,
    "wordsIndexed": 500
  }
}
```

### `GET /api/health`

```json
{
  "status": "ok",
  "trieReady": true,
  "wordCount": 500,
  "nodeCount": 4821
}
```

---

## Data Structures Explained

### TrieNode

```js
class TrieNode {
  constructor() {
    this.children = {};   // { 'a': TrieNode, 'b': TrieNode }
    this.isEnd = false;   // true if this node is the end of a word
    this.word = null;     // stores full word at end nodes
  }
}
```

### Complexity Analysis

| Operation | Trie | Array/Linear |
|-----------|------|-------------|
| Insert    | O(L) | O(1) push   |
| Search (exact) | O(L) | O(N·L) |
| Prefix suggestions | O(L + K) | O(N·L) |
| Space | O(Σ · N · L) shared | O(N · L) |

Where:
- **L** = length of the word/prefix
- **N** = total number of words
- **K** = number of results returned
- **Σ** = alphabet size (26 for English)

Shared prefixes in the Trie mean "apple" and "apply" share nodes for `a-p-p-l`, making the real-world space much better than the worst case.

---

## Viva Talking Points

1. **Why Trie over Array?**
   - Array `.filter(w => w.startsWith(q))` = O(N·L). For 100,000 words and prefix length 5, that's 500,000 character comparisons per keystroke.
   - Trie traverses exactly L nodes to reach the prefix node, then DFS collects results. Searching "react" in a 100k-word Trie visits 5 nodes — not 100,000.

2. **Why load into memory instead of querying MongoDB each time?**
   - MongoDB network round-trip ≈ 2–20ms. Trie in RAM ≈ 0.01–0.1ms. For an autocomplete that fires on every 300ms debounce tick, latency is everything.

3. **What is debouncing and why is it critical?**
   - Without it: typing "algorithm" (9 chars) = 9 HTTP requests.
   - With 300ms debounce: typically 1–2 requests (after the user pauses).
   - Implementation: `useEffect` + `setTimeout` + cleanup via `clearTimeout`.

4. **Memory usage?**
   - Each TrieNode is an object with a `children` map. For 100k English words, typical Trie uses ~50–100MB RAM — acceptable for a server process.
   - Optimization possible: compress single-child chains (Patricia Trie / Radix Tree).

5. **How would you scale this?**
   - Redis Trie for distributed setups
   - Lazy loading subtrees from disk for billion-word datasets
   - Approximate matching (edit distance) for typo tolerance

---

## File Structure

```
autocomplete/
├── backend/
│   ├── trie.js       ← Trie data structure (scratch implementation)
│   ├── server.js     ← Express server + MongoDB loader
│   └── package.json
└── frontend/
    ├── index.html
    ├── vite.config.js
    ├── package.json
    └── src/
        ├── main.jsx
        ├── App.jsx   ← React component with debounce + dropdown
        └── App.css
```
