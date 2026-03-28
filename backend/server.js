/**
 * BACKEND — Node.js + Express
 *
 * Startup sequence:
 *   1. Connect to MongoDB
 *   2. Load ALL words from the `words` collection into the Trie (in-memory)
 *   3. Serve the /api/suggest endpoint — O(L) lookups, no DB hit per request
 *
 * Why load into memory?
 *   MongoDB query per keystroke = network round-trip each time (~5–20ms)
 *   Trie in RAM = microsecond lookup. This is the architectural win to explain in viva.
 */

const express = require('express');
const cors = require('cors');
const { MongoClient } = require('mongodb');
const Trie = require('./trie');

const app = express();
app.use(cors());
app.use(express.json());

// ─── Configuration ────────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME   = 'autocomplete_db';
const COLLECTION = 'words';
const PORT      = process.env.PORT || 5000;

// ─── Global Trie instance (shared across all requests) ───────────────────────
const trie = new Trie();
let trieReady = false;

// ─── Seed data (used only if MongoDB collection is empty) ────────────────────
// In production, this collection would have 100k+ words from a dictionary file
const SEED_WORDS = [
  // Programming
  "algorithm","array","abstract","abstraction","argument","assertion","attribute",
  "binary","boolean","buffer","bytecode","branch","breakpoint","benchmark",
  "cache","callback","class","closure","compile","concurrency","constructor",
  "data","database","deadlock","declaration","dependency","design","debugger",
  "encapsulation","exception","execution","expression","extension",
  "function","framework","factory","fibonacci","firewall","frontend",
  "garbage","generator","graph","global","getter",
  "hash","heap","heuristic","hook","http","handler",
  "inheritance","interface","iteration","index","import","instance",
  "javascript","json","join","jvm",
  "kernel","key","kotlin",
  "lambda","library","linker","loop","list","logic","lexer",
  "memory","method","module","mutex","middleware","mongoose","mongodb",
  "namespace","node","null","network","nginx",
  "object","operator","overflow","output","optimization",
  "package","pointer","prefix","promise","prototype","process","parser","polymorphism",
  "query","queue","quicksort",
  "recursion","reference","regex","render","request","response","runtime","react","rest",
  "schema","scope","server","singleton","socket","stack","string","struct","syntax","sort","search",
  "thread","tree","trie","token","typescript","traverse","testing",
  "undefined","union","upload","utility",
  "variable","vector","virtual","void","version","validation",
  "webpack","websocket","wrapper",
  "yield",
  "zero",
  // Common English words
  "about","above","across","action","after","again","against","age","ago","agree",
  "ahead","all","allow","almost","along","already","also","although","always","among",
  "amount","and","another","answer","any","apart","appear","apply","area","around",
  "ask","aspect","assist","assume","attempt","attend","aware",
  "back","balance","base","because","become","before","begin","believe","between","beyond",
  "both","break","bring","build","business","but","by",
  "call","can","carry","case","cause","change","check","choose","clear","close",
  "come","complete","concern","condition","connect","consider","contain","control","cost","could","create","current",
  "deal","decide","define","depend","describe","determine","develop","different","direct","discover","discuss",
  "distance","do","down","draw","drive","during",
  "each","early","effect","effort","eight","else","end","enough","enter","environment","establish",
  "even","event","every","evidence","example","expect","experience","explain","express",
  "fact","fail","far","feel","few","field","find","first","follow","for","force","form","forward","found","from","full",
  "get","give","go","good","government","great","group","grow","guide",
  "happen","hard","have","help","here","high","history","hold","home","hour","how","human",
  "idea","identify","if","impact","important","include","increase","indicate","interest","involve","issue",
  "just","keep","kind","know","knowledge",
  "large","last","later","lead","learn","leave","less","level","life","light","like","likely",
  "limit","line","little","live","local","long","look","lose","love","low",
  "main","make","many","mark","matter","may","mean","meet","might","model","moment","more","most","move","much","must",
  "need","new","next","nothing","now","number",
  "occur","offer","often","open","opportunity","order","other","over","own",
  "part","people","perhaps","place","plan","play","point","possible","present","problem","provide","public",
  "range","reach","reason","receive","relate","remain","require","result","rise","role","run",
  "same","say","second","see","seem","set","show","since","situation","six","small","so","social","some",
  "something","sometimes","speak","start","state","still","study","support","system",
  "take","talk","tell","term","than","that","then","there","these","they","think","this","through","time","to",
  "today","together","toward","try","turn","type",
  "under","until","use","usually",
  "value","very","view",
  "want","way","well","when","where","which","while","who","will","within","without","word","work","world","would","write"
];

// ─── Load words from MongoDB into Trie ───────────────────────────────────────
async function loadTrieFromMongo() {
  console.log('[Trie] Connecting to MongoDB...');
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);

    // Seed if empty
    const count = await col.countDocuments();
    if (count === 0) {
      console.log('[Mongo] Collection empty — seeding with dictionary words...');
      await col.insertMany(SEED_WORDS.map(w => ({ word: w })));
      console.log(`[Mongo] Seeded ${SEED_WORDS.length} words.`);
    }

    // Load ALL words into Trie
    console.log('[Trie] Loading words from MongoDB into memory...');
    const cursor = col.find({}, { projection: { word: 1, _id: 0 } });
    let loaded = 0;

    await cursor.forEach(doc => {
      if (doc.word) {
        trie.insert(doc.word);
        loaded++;
      }
    });

    console.log(`[Trie] ✓ Loaded ${loaded} words | ${trie.nodeCount} nodes | Ready for O(L) lookups`);
    trieReady = true;
  } catch (err) {
    console.error('[Mongo] Connection failed:', err.message);
    console.log('[Fallback] Loading seed words directly into Trie...');
    SEED_WORDS.forEach(w => trie.insert(w));
    console.log(`[Trie] ✓ Fallback: ${trie.wordCount} words | ${trie.nodeCount} nodes`);
    trieReady = true;
  } finally {
    await client.close();
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    trieReady,
    wordCount: trie.wordCount,
    nodeCount: trie.nodeCount,
  });
});

/**
 * GET /api/suggest?q=pre&limit=10
 *
 * 1. Validate input
 * 2. Call trie.getSuggestions(prefix) — O(L) traversal + O(K) DFS collect
 * 3. Return JSON
 *
 * No database hit here. The Trie is in-memory. This is the key design decision.
 */
app.get('/api/suggest', (req, res) => {
  if (!trieReady) {
    return res.status(503).json({ error: 'Trie not ready yet. Try again in a moment.' });
  }

  const query = (req.query.q || '').trim().toLowerCase();
  const limit = Math.min(parseInt(req.query.limit) || 10, 20);

  if (!query) {
    return res.json({ query: '', suggestions: [], meta: { count: 0 } });
  }

  if (query.length > 50) {
    return res.status(400).json({ error: 'Query too long.' });
  }

  const start = process.hrtime.bigint();
  const suggestions = trie.getSuggestions(query, limit);
  const elapsed = Number(process.hrtime.bigint() - start); // nanoseconds

  res.json({
    query,
    suggestions,
    meta: {
      count: suggestions.length,
      lookupTimeNs: elapsed,
      lookupTimeMs: (elapsed / 1_000_000).toFixed(3),
      trieNodes: trie.nodeCount,
      wordsIndexed: trie.wordCount,
    }
  });
});

// ─── Bootstrap ────────────────────────────────────────────────────────────────
loadTrieFromMongo().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚀 Server running on http://localhost:${PORT}`);
    console.log(`   GET /api/suggest?q=<prefix>&limit=10`);
    console.log(`   GET /api/health\n`);
  });
});
