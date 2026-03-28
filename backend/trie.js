/**
 * TRIE (PREFIX TREE) — Implemented from scratch
 *
 * Each node stores:
 *   children : Map<char, TrieNode>  — up to 26 children (one per letter)
 *   isEnd    : boolean              — marks end of a valid word
 *   word     : string | null        — the full word (stored only at leaf/end)
 *
 * Time Complexity:
 *   insert()        → O(L)   where L = word length
 *   search()        → O(L)
 *   getSuggestions()→ O(L + K) where K = number of results collected
 *
 * Space Complexity: O(ALPHABET_SIZE × N × L) worst case
 *   In practice: shared prefixes collapse, so much better than storing N full strings
 */

class TrieNode {
  constructor() {
    this.children = {};   // { 'a': TrieNode, 'b': TrieNode, ... }
    this.isEnd = false;
    this.word = null;
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
    this._wordCount = 0;
    this._nodeCount = 1; // root
  }

  /**
   * Insert a word into the Trie.
   * Traverse character by character, creating nodes where missing.
   * Mark the last node as a word-end.
   */
  insert(word) {
    if (!word || typeof word !== 'string') return;
    const w = word.toLowerCase().trim();
    if (!w) return;

    let node = this.root;

    for (const char of w) {
      if (!node.children[char]) {
        node.children[char] = new TrieNode();
        this._nodeCount++;
      }
      node = node.children[char];
    }

    if (!node.isEnd) {
      node.isEnd = true;
      node.word = w;
      this._wordCount++;
    }
  }

  /**
   * Search if an exact word exists in the Trie.
   * Returns true/false.
   */
  search(word) {
    const node = this._traverse(word);
    return node !== null && node.isEnd;
  }

  /**
   * Get up to `limit` suggestions for a given prefix.
   *
   * Step 1 — Traverse to the prefix node  → O(L)
   * Step 2 — DFS from that node to collect all words below it → O(K)
   *
   * If the prefix node doesn't exist, return [] immediately (entire subtree pruned).
   */
  getSuggestions(prefix, limit = 10) {
    if (!prefix) return [];
    const prefixNode = this._traverse(prefix.toLowerCase().trim());
    if (!prefixNode) return []; // prefix not in trie at all

    const results = [];
    this._dfs(prefixNode, results, limit);
    return results;
  }

  /**
   * Internal: traverse from root following each character of the string.
   * Returns the node at the end of the string, or null if path breaks.
   */
  _traverse(str) {
    let node = this.root;
    for (const char of str) {
      if (!node.children[char]) return null;
      node = node.children[char];
    }
    return node;
  }

  /**
   * Internal: DFS from a node, collecting words in alphabetical order.
   * Alphabetical because Object.keys preserves insertion order,
   * and we insert in sorted order (or sort children keys here).
   */
  _dfs(node, results, limit) {
    if (results.length >= limit) return;
    if (node.isEnd) results.push(node.word);

    // Sort children keys for consistent alphabetical ordering
    const sortedKeys = Object.keys(node.children).sort();
    for (const char of sortedKeys) {
      if (results.length >= limit) break;
      this._dfs(node.children[char], results, limit);
    }
  }

  get wordCount() { return this._wordCount; }
  get nodeCount() { return this._nodeCount; }
}

module.exports = Trie;
