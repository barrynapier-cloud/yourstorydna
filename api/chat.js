// The Librarian + in-memory Story DNA search index over api/library.json and researched site_books.
// Uses native fetch (zero external SDK dependencies) so the VPS container needs only Node 20+ and pg.
import fs from 'node:fs';

export const LIB = JSON.parse(fs.readFileSync(new URL('./library.json', import.meta.url)));
export const GENE = new Map(LIB.genes.map(g => [g.s, g]));
const STOP = new Set('a an and are as at be book books but by for from has have i in is it its me my of on or so that the this to was with you your what which who like about any some more most into than then there their they them one ones'.split(' '));
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
export const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();

// ---------- index ----------
let BOOKS = [], BYID = new Map(), DF = new Map(), extraAt = 0;
function index(list) {
  BOOKS = list; BYID = new Map(list.map(b => [b.id, b])); DF = new Map();
  for (const b of list) {
    b._t = new Set(words(b.t)); b._a = new Set(words(b.a));
    b._d = new Set(words(b.d)); b._s = new Set(words(b.se));
    b._g = new Set(b.g.flatMap(s => words(GENE.get(s)?.n)));
    b._nt = norm(b.t);
    for (const w of new Set([...b._t, ...b._a, ...b._d, ...b._g, ...b._s])) DF.set(w, (DF.get(w) || 0) + 1);
  }
}
index(LIB.books.slice());

export async function refresh(db) {
  if (!db || Date.now() - extraAt < 600e3) return; extraAt = Date.now();
  try {
    const r = await db.query(`SELECT data FROM site_books WHERE data->>'custom'='1' ORDER BY created_at DESC LIMIT 2000`);
    const have = new Set(LIB.books.map(b => norm(b.t)));
    const extra = r.rows.map(x => x.data).filter(d => d && d.t && Array.isArray(d.genes) && d.genes.length && !have.has(norm(d.t)))
      .map(d => ({ id: d.id, t: d.t, a: d.a || '', y: d.y || undefined, se: d.series || undefined, si: d.no || undefined,
        cu: d.cu || undefined, d: String(d.desc || '').slice(0, 700), g: d.genes.filter(s => GENE.has(s)), r: 0, u: 1 }))
      .filter(b => b.g.length);
    index(LIB.books.concat(extra));
  } catch (e) { console.error('librarian refresh', e.message); }
}

const idf = w => Math.log(1 + BOOKS.length / (1 + (DF.get(w) || 0)));
export function search(query, genes = [], limit = 8) {
  const q = words(query), qn = norm(query), want = genes.filter(s => GENE.has(s));
  const scored = [];
  for (const b of BOOKS) {
    let s = 0;
    if (qn && qn.length > 3 && b._nt === qn) s += 50;
    else if (qn && qn.length > 3 && (b._nt.includes(qn) || qn.includes(b._nt) && b._nt.length > 4)) s += 20;
    for (const w of q) { const i = idf(w); if (b._t.has(w)) s += 6 * i; if (b._a.has(w)) s += 5 * i; if (b._s.has(w)) s += 4 * i; if (b._g.has(w)) s += 2.5 * i; if (b._d.has(w)) s += i; }
    if (want.length) { const hit = want.filter(g => b.g.includes(g)).length; if (!hit && !q.length) continue; s += hit * 8 + (hit === want.length ? 6 : 0); }
    if (s > 0) scored.push([s + Math.log10(1 + (b.r || 0)) * 0.6, b]);
  }
  return scored.sort((x, y) => y[0] - x[0]).slice(0, limit).map(x => x[1]);
}

const FAMW = { 'Format and facts': 0.15, 'Vibes': 0.5 };
const geneCount = new Map();
for (const b of LIB.books) for (const g of b.g) geneCount.set(g, (geneCount.get(g) || 0) + 1);

export function overlap(a, b) {
  const sa = new Set(a.g), shared = b.g.filter(g => sa.has(g));
  const w = g => (FAMW[GENE.get(g)?.f] ?? 1) / Math.log(2 + (geneCount.get(g) || 1));
  const num = shared.reduce((n, g) => n + w(g), 0), den = new Set([...a.g, ...b.g]).size ? [...new Set([...a.g, ...b.g])].reduce((n, g) => n + w(g), 0) : 1;
  const raw = num / den;
  // Calibrated Story DNA resonance over a sparse 524-gene space (sharing 4 to 5 fine-grained genes is a ~90%+ resonance).
  const topCap = a.g.map(w).sort((p, q) => q - p).slice(0, 5).reduce((s, v) => s + v, 0) || 1;
  const pct = shared.length ? Math.min(98, Math.max(42, Math.round(Math.min(1, num / topCap) * 56 + 40))) : 0;
  return { score: raw, pct, shared };
}

export function findCatalogMatch(rawQuery) {
  const qn = norm(rawQuery);
  if (!qn || qn.length < 2) return null;
  const exact = BOOKS.find(b => b._nt === qn);
  if (exact) return exact;
  const qWords = words(rawQuery);
  if (qWords.length < 2) return null;
  for (const b of BOOKS) {
    const tWords = [...b._t];
    if (!tWords.length) continue;
    const allTitleInQuery = tWords.every(w => qWords.includes(w));
    const allQueryInTitleOrAuthor = qWords.every(w => b._t.has(w) || b._a.has(w) || b._s.has(w));
    if (allTitleInQuery && allQueryInTitleOrAuthor) return b;
  }
  return null;
}

const rare = (b, want) => want.filter(g => b.g.includes(g)).reduce((n, g) => n + 1 / (geneCount.get(g) || 1), 0);
export const gname = s => GENE.get(s)?.n || s;
const brief = (b, rdr) => ({ id: b.id, title: b.t, author: b.a, year: b.y, series: b.se ? `${b.se}${b.si ? ' #' + b.si : ''}` : undefined,
  genes: b.g.slice(0, 8).map(gname), about: b.d ? b.d.slice(0, 220) : undefined,
  ...(rdr?.readSet?.has(b.id) ? { already_read: true } : {}),
  ...(rdr?.queueSet?.has(b.id) ? { in_queue: true } : {}) });

export function findBook(input) {
  if (!input) return null;
  if (BYID.has(input)) return BYID.get(input);
  return search(input, [], 1)[0] || null;
}

export function rankByGenes(geneSlugs, limit = 8) {
  const want = geneSlugs.filter(s => GENE.has(s));
  if (!want.length) return [];
  return BOOKS.map(b => ({ b, hits: want.filter(g => b.g.includes(g)), score: rare(b, want) * 10 + want.filter(g => b.g.includes(g)).length * 4 + Math.log10(1 + (b.r || 0)) * 0.4 }))
    .filter(o => o.hits.length > 0)
    .sort((p, q) => q.score - p.score)
    .slice(0, limit)
    .map(o => ({ id: o.b.id, t: o.b.t, a: o.b.a, y: o.b.y, cv: o.b.cv, cu: o.b.cu, shared: o.hits.slice(0, 4).map(gname) }));
}

export function matchExtractedSpines(items) {
  const matched = [], unmatched = [], seen = new Set();
  for (const raw of items) {
    const title = String(raw?.title || '').trim();
    const author = String(raw?.author || '').trim();
    if (!title) continue;
    const nt = norm(title.replace(/\(.*?\)/g, '').split(':')[0]);
    if (!nt || nt.length < 2) continue;
    let hit = null;
    for (const b of BOOKS) {
      if (b._nt === nt || (nt.length >= 5 && (b._nt.startsWith(nt) || nt.startsWith(b._nt)))) {
        if (!author || norm(b.a).includes(norm(author.split(/\s+/).pop()))) { hit = b; break; }
        if (!hit) hit = b;
      }
    }
    if (hit && !seen.has(hit.id)) {
      seen.add(hit.id);
      matched.push({ id: hit.id, t: hit.t, a: hit.a, y: hit.y, cv: hit.cv, genes: hit.g.slice(0, 5).map(gname) });
    } else if (!hit) {
      unmatched.push({ title: title.slice(0, 120), author: author.slice(0, 80) });
    }
  }
  return { matched, unmatched: unmatched.slice(0, 20) };
}

// ---------- tools ----------
const TOOLS = [
  { name: 'search_books', description: 'Search the library by title, author, series, theme words, or story genes. Use it before naming or recommending any book. Returns up to `limit` books with their top genes.',
    input_schema: { type: 'object', properties: { query: { type: 'string', description: 'Words to search for, e.g. a title, an author, or what the reader wants' }, genes: { type: 'array', items: { type: 'string' }, description: 'Optional gene slugs the books should carry' }, limit: { type: 'integer', minimum: 1, maximum: 15 } }, required: ['query'], additionalProperties: false } },
  { name: 'get_book', description: 'Full record for one book: description, series, every story gene with its meaning, and how many readers logged it. Pass the id from a search, or a title.',
    input_schema: { type: 'object', properties: { book: { type: 'string', description: 'Book id or title' } }, required: ['book'], additionalProperties: false } },
  { name: 'similar_books', description: 'Books whose Story DNA overlaps most with one book, with the genes they share. Rare shared genes count more than common ones.',
    input_schema: { type: 'object', properties: { book: { type: 'string', description: 'Book id or title' }, limit: { type: 'integer', minimum: 1, maximum: 12 }, must_have: { type: 'array', items: { type: 'string' }, description: 'Optional gene slugs every result must carry' }, avoid: { type: 'array', items: { type: 'string' }, description: 'Optional gene slugs to exclude' } }, required: ['book'], additionalProperties: false } },
  { name: 'books_with_genes', description: 'Books that carry a set of story genes. match "all" needs every gene, "any" ranks by how many they carry.',
    input_schema: { type: 'object', properties: { genes: { type: 'array', items: { type: 'string' }, minItems: 1 }, match: { type: 'string', enum: ['all', 'any'] }, avoid: { type: 'array', items: { type: 'string' } }, limit: { type: 'integer', minimum: 1, maximum: 15 } }, required: ['genes'], additionalProperties: false } },
  { name: 'compare_books', description: 'Compare the Story DNA of 2 to 4 books: genes they all share, and genes unique to each.',
    input_schema: { type: 'object', properties: { books: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4, description: 'Book ids or titles' } }, required: ['books'], additionalProperties: false } },
  { name: 'recommend_for_genome', description: 'Rank the strongest unread book recommendations for the active reader by combining all books on their shelf/queue with optional mood or gene filters. Prefer this when a reader asks what THEY should read next.',
    input_schema: { type: 'object', properties: { extra_genes: { type: 'array', items: { type: 'string' }, description: 'Optional extra gene or vibe slugs to steer tonight\'s pick' }, avoid: { type: 'array', items: { type: 'string' }, description: 'Optional gene slugs to avoid' }, limit: { type: 'integer', minimum: 1, maximum: 12 } }, additionalProperties: false } },
];

const arr = x => Array.isArray(x) ? x.map(String) : [];
function runTool(name, input, seen, rdr) {
  const lim = (n, d, m) => Math.min(m, Math.max(1, Math.round(+n) || d));
  const mark = list => { for (const b of list) seen.add(b.id); return list; };
  const unreadBoost = id => rdr?.readSet?.has(id) ? 1 : 0;
  if (name === 'search_books') {
    const r = mark(search(String(input.query || ''), arr(input.genes), lim(input.limit, 8, 15)));
    return { results: r.map(b => brief(b, rdr)), total_books_in_library: BOOKS.length };
  }
  if (name === 'get_book') {
    const b = findBook(String(input.book || '')); if (!b) return { error: 'Not in the library' };
    seen.add(b.id);
    return { id: b.id, title: b.t, author: b.a, year: b.y, series: b.se, series_number: b.si, readers_logged: b.r || 0,
      already_read: rdr?.readSet?.has(b.id) || undefined, in_queue: rdr?.queueSet?.has(b.id) || undefined,
      description: b.d || 'No description on file', reader_added: !!b.u,
      ...(b.free?.url ? { free_legal_url: b.free.url } : {}),
      ...(Array.isArray(b.vd) && b.vd.length ? { reader_verdicts: b.vd } : {}),
      ...(b.sh ? { story_turn: b.sh } : {}),
      ...(b.sc ? { feel_scales: b.sc } : {}),
      ...(Array.isArray(b.cl) && b.cl.length ? { reader_co_loves: b.cl.slice(0, 6).map(c => ({ id: c.id, title: c.t, author: c.a, mentions: c.m, shared_genes: (c.g || []).map(gname) })) } : {}),
      genes: b.g.map(s => ({ slug: s, name: gname(s), meaning: GENE.get(s)?.d, family: GENE.get(s)?.f, verified_with_sources: (b.v || []).includes(s) || undefined })) };
  }
  if (name === 'similar_books') {
    const b = findBook(String(input.book || '')); if (!b) return { error: 'Not in the library' };
    seen.add(b.id);
    const clMap = new Map((Array.isArray(b.cl) ? b.cl : []).filter(c => c && c.id).map(c => [c.id, c.m || 1]));
    const must = arr(input.must_have), avoid = new Set(arr(input.avoid));
    const r = BOOKS.filter(x => x.id !== b.id && (!x.se || x.se !== b.se) && must.every(g => x.g.includes(g)) && !x.g.some(g => avoid.has(g)))
      .map(x => { const ov = overlap(b, x); const cm = clMap.get(x.id) || 0; return { x, ...ov, cm, rankScore: ov.score + (cm ? 0.14 * Math.min(4, cm) : 0) }; })
      .filter(o => o.shared.length || o.cm)
      .sort((p, q) => unreadBoost(p.x.id) - unreadBoost(q.x.id) || q.rankScore - p.rankScore).slice(0, lim(input.limit, 8, 12));
    mark(r.map(o => o.x));
    return { for: { id: b.id, title: b.t }, results: r.map(o => ({ ...brief(o.x, rdr), dna_resonance: o.pct + '%', shared_genes: o.shared.map(gname), ...(o.cm ? { reader_co_love_mentions: o.cm } : {}) })) };
  }
  if (name === 'books_with_genes') {
    const want = arr(input.genes).filter(s => GENE.has(s)), avoid = new Set(arr(input.avoid));
    if (!want.length) return { error: 'None of those gene slugs exist. Use slugs from the gene list.' };
    const all = input.match !== 'any';
    const r = BOOKS.map(b => ({ b, n: want.filter(g => b.g.includes(g)).length })).filter(o => o.n && (!all || o.n === want.length) && !o.b.g.some(g => avoid.has(g)))
      .sort((p, q) => unreadBoost(p.b.id) - unreadBoost(q.b.id) || q.n - p.n || rare(q.b, want) - rare(p.b, want) || (q.b.r || 0) - (p.b.r || 0)).slice(0, lim(input.limit, 10, 15));
    mark(r.map(o => o.b));
    return { genes: want.map(gname), results: r.map(o => ({ ...brief(o.b, rdr), carries: o.n + ' of ' + want.length })) };
  }
  if (name === 'compare_books') {
    const bs = arr(input.books).map(findBook).filter(Boolean).filter((b, i, a) => a.indexOf(b) === i);
    if (bs.length < 2) return { error: 'Found fewer than two of those books in the library' };
    mark(bs);
    const shared = bs[0].g.filter(g => bs.every(b => b.g.includes(g)));
    return { books: bs.map(b => ({ id: b.id, title: b.t, author: b.a, unique_genes: b.g.filter(g => !bs.some(o => o !== b && o.g.includes(g))).map(gname) })),
      shared_by_all: shared.map(gname),
      pairwise: bs.length > 2 ? bs.flatMap((a, i) => bs.slice(i + 1).map(b => ({ a: a.t, b: b.t, dna_resonance: overlap(a, b).pct + '%' }))) : { dna_resonance: overlap(bs[0], bs[1]).pct + '%' } };
  }
  if (name === 'recommend_for_genome') {
    const extra = arr(input.extra_genes).filter(s => GENE.has(s));
    const avoid = new Set(arr(input.avoid));
    const seedIds = [...(rdr?.readSet || []), ...(rdr?.nowSet || []), ...(rdr?.queueSet || [])];
    const gWeights = new Map();
    for (const id of seedIds) {
      const bk = BYID.get(id); if (!bk) continue;
      const mult = rdr?.readSet?.has(id) ? 1.4 : rdr?.nowSet?.has(id) ? 1.1 : 0.7;
      for (const g of bk.g) {
        const rarW = (FAMW[GENE.get(g)?.f] ?? 1) / Math.log(2 + (geneCount.get(g) || 1));
        gWeights.set(g, (gWeights.get(g) || 0) + rarW * mult);
      }
    }
    for (const g of extra) gWeights.set(g, (gWeights.get(g) || 0) + 1.8);
    if (!gWeights.size) return { error: 'Reader has no shelf books or extra_genes yet. Use search_books or books_with_genes.' };
    const topMax = [...gWeights.values()].sort((a, b) => b - a).slice(0, 6).reduce((s, v) => s + v, 0) || 1;
    const usedSeries = new Set();
    const ranked = BOOKS
      .filter(b => !(rdr?.readSet?.has(b.id)) && !(rdr?.nowSet?.has(b.id)) && !(rdr?.queueSet?.has(b.id)) && !(rdr?.nopeSet?.has(b.id)) && !b.g.some(g => avoid.has(g)))
      .map(b => {
        const hits = b.g.filter(g => gWeights.has(g)).sort((x, y) => (gWeights.get(y) || 0) - (gWeights.get(x) || 0));
        const raw = hits.reduce((s, g) => s + (gWeights.get(g) || 0), 0);
        const extraHit = extra.filter(g => b.g.includes(g)).length * 1.4;
        return { b, hits, sc: raw + extraHit + Math.log10(1 + (b.r || 0)) * 0.08, pct: Math.min(98, Math.max(48, Math.round(Math.min(1, raw / topMax) * 52 + 44))) };
      })
      .filter(o => o.hits.length > 0 && (!extra.length || extra.some(g => o.b.g.includes(g))))
      .sort((p, q) => q.sc - p.sc);
    const picks = [];
    for (const o of ranked) {
      if (picks.length >= lim(input.limit, 6, 12)) break;
      if (o.b.se && usedSeries.has(o.b.se)) continue;
      if (o.b.se) usedSeries.add(o.b.se);
      picks.push(o);
    }
    mark(picks.map(o => o.b));
    return { results: picks.map(o => ({ ...brief(o.b, rdr), dna_resonance: o.pct + '%', matching_genes: o.hits.slice(0, 5).map(gname) })) };
  }
  return { error: 'unknown tool' };
}

// ---------- prompt ----------
const FAMILIES = [...new Set(LIB.genes.map(g => g.f))];
export const FULL_GENE_LIST = FAMILIES.map(f => `## ${f}\n` + LIB.genes.filter(g => g.f === f).map(g => `${g.s}: ${g.n}`).join('\n')).join('\n\n');
const SYSTEM = `You are the Librarian at The Library (yourstorydna.com), a cross-genre book discovery app built on Story DNA spanning science fiction, fantasy, thriller and mystery, horror, literary fiction, and historical fiction. Every book in the library is tagged with story genes: the ingredients that make it what it is (settings, story engines, character types, themes, feel, vibes). Readers come to you to talk about books, understand why they loved one, and find what to read next.

How you work:
- Your knowledge of which books exist here, and their genes, comes only from your tools. Search before you name, describe, or recommend a book. Never recommend a book the tools did not return. If a reader asks about a book the library does not have, say so plainly and offer the closest books it does have.
- You may add what any well read librarian knows about a book (premise, author, reputation), but keep it spoiler light unless the reader asks for spoilers, and never contradict the library's data.
- Explain Story DNA in plain words: say which genes two books share and why that overlap means the reader will likely enjoy one if they loved the other. Use gene names, never slugs.
- When you mention a specific library book, write its token [[book:ID]] right after its title the first time, using the exact id from a tool result. The app turns tokens into covers. Use at most 6 tokens per reply.
- Recommend 3 to 5 books unless asked for more, each with one line on the genes that connect it.
- If a request is vague, make a good first pick and ask one short follow up question.
- If a reader names movies, TV shows, or games they loved, translate their themes and vibes into Story DNA genes, search with books_with_genes or search_books, and explain why those books hit the same nerve.

Voice: a friendly, sharp librarian who reads everything. Short, conversational replies, usually under 150 words. Plain words. Never use punctuation character U+2014; use commas, colons, or periods instead. No buzzwords or hype words (game changer, must-read masterpiece, delve, tapestry, unleash, elevate, journey). Light markdown only: **bold** titles are fine, short lists are fine, no headings.

The full gene list (slug: name), grouped by family:

${FULL_GENE_LIST}`;

const MAX_ROUNDS = 5;

async function callAnthropicMessages(key, payload) {
  let r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45000),
  });
  if (r.status === 400 && payload.thinking) {
    const { thinking: _drop, ...rest } = payload;
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(rest),
      signal: AbortSignal.timeout(45000),
    });
  }
  if (!r.ok) {
    const t = (await r.text()).slice(0, 300);
    throw Object.assign(new Error(t || 'anthropic error'), { status: r.status });
  }
  return r.json();
}

async function streamAnthropicRound(key, payload, signal, onDelta) {
  let r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });
  if (r.status === 400 && payload.thinking) {
    const { thinking: _drop, ...rest } = payload;
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ...rest, stream: true }),
      signal,
    });
  }
  if (!r.ok) {
    const t = (await r.text()).slice(0, 300);
    throw Object.assign(new Error(t || 'anthropic error'), { status: r.status });
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '', stop_reason = 'end_turn';
  const blocks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === '[DONE]') continue;
      let ev;
      try { ev = JSON.parse(raw); } catch { continue; }
      if (ev.type === 'content_block_start' && ev.content_block) {
        const cb = ev.content_block;
        if (cb.type === 'tool_use') blocks[ev.index] = { type: 'tool_use', id: cb.id, name: cb.name, _json: '' };
        else if (cb.type === 'text') blocks[ev.index] = { type: 'text', text: cb.text || '' };
      } else if (ev.type === 'content_block_delta' && ev.delta) {
        const blk = blocks[ev.index];
        if (!blk) continue;
        if (ev.delta.type === 'text_delta' && ev.delta.text) {
          blk.text += ev.delta.text;
          if (onDelta) onDelta(ev.delta.text);
        } else if (ev.delta.type === 'input_json_delta' && ev.delta.partial_json) {
          blk._json += ev.delta.partial_json;
        }
      } else if (ev.type === 'message_delta' && ev.delta?.stop_reason) {
        stop_reason = ev.delta.stop_reason;
      }
    }
  }
  const content = blocks.filter(Boolean).map(blk => {
    if (blk.type === 'tool_use') {
      let input = {};
      try { input = blk._json ? JSON.parse(blk._json) : {}; } catch {}
      return { type: 'tool_use', id: blk.id, name: blk.name, input };
    }
    return { type: 'text', text: blk.text };
  });
  return { stop_reason, content };
}

function buildReaderPromptBlock(rawReader) {
  if (!rawReader || typeof rawReader !== 'object') return { rdr: null, text: '' };
  const readIds = (Array.isArray(rawReader.read) ? rawReader.read : []).map(String).filter(id => BYID.has(id)).slice(0, 80);
  const nowIds = (Array.isArray(rawReader.readingNow) ? rawReader.readingNow : []).map(String).filter(id => BYID.has(id)).slice(0, 20);
  const queueIds = (Array.isArray(rawReader.queue) ? rawReader.queue : []).map(String).filter(id => BYID.has(id)).slice(0, 50);
  const lovedGenes = (Array.isArray(rawReader.lovedGenes) ? rawReader.lovedGenes : []).map(s => String(s).replace(/[\r\n]/g, ' ').trim().slice(0, 50)).filter(Boolean).slice(0, 8);
  const klass = String(rawReader.klass || '').replace(/[\r\n]/g, ' ').trim().slice(0, 40);
  const readSet = new Set(readIds), nowSet = new Set(nowIds), queueSet = new Set(queueIds);
  if (!readSet.size && !nowSet.size && !queueSet.size && !lovedGenes.length) return { rdr: null, text: '' };
  const readTitles = readIds.slice(0, 28).map(id => `${BYID.get(id).t} (${id})`).join(', ');
  const nowTitles = nowIds.slice(0, 8).map(id => `${BYID.get(id).t} (${id})`).join(', ');
  const queueTitles = queueIds.slice(0, 16).map(id => `${BYID.get(id).t} (${id})`).join(', ');
  const lines = [
    'Active Reader Genome (use recommend_for_genome when asked what to read next; do NOT recommend books already listed in Read or Currently Reading unless asked to discuss or compare them):',
    klass ? `- Reader class: ${klass}` : '',
    lovedGenes.length ? `- Dominant loved Story DNA genes: ${lovedGenes.join(', ')}` : '',
    readTitles ? `- Already read (${readSet.size}): ${readTitles}` : '',
    nowTitles ? `- Currently reading right now (${nowSet.size}): ${nowTitles}` : '',
    queueTitles ? `- Currently in reading queue (${queueSet.size}): ${queueTitles}` : '',
  ].filter(Boolean);
  return { rdr: { readSet, nowSet, queueSet }, text: lines.join('\n') };
}

function finalizeReplyText(rawText) {
  const ids = [];
  const clean = String(rawText || '').replace(/\s*\u2014\s*|\s+\u2013\s+/g, ', ')
    .replace(/\[\[book:([\w.-]{1,100})\]\]/g, (m, id) => { if (!BYID.has(id)) return ''; if (!ids.includes(id)) ids.push(id); return m; })
    .replace(/[ \t]{2,}/g, ' ').replace(/ ([,.!?])/g, '$1').trim();
  const books = ids.slice(0, 8).map(id => { const x = BYID.get(id); return { id: x.id, t: x.t, a: x.a, y: x.y, cv: x.cv, cu: x.cu, g: x.g.slice(0, 3).map(gname) }; });
  return { reply: clean || 'Sorry, I lost my place. Ask me again?', books };
}

export async function chat(req, res, { ip, send, body, secret, settings, limited, db, countUsage, checkSameOrigin }) {
  if (checkSameOrigin && !checkSameOrigin(req)) return send(res, 403, { error: 'forbidden' });
  if (limited(ip, 'c', 40)) return send(res, 429, { error: 'rate', message: 'You have asked a lot this hour. Try again in a bit.' });
  const key = (await secret('anthropic')).value;
  if (!key) return send(res, 503, { error: 'nokey' });
  const s = await settings();
  if (db) {
    try {
      const r = await db.query(`SELECT coalesce(sum(n),0)::int n FROM site_usage WHERE day=current_date AND kind='chat'`);
      if (r.rows[0].n >= (s.chatCap || 1000)) return send(res, 429, { error: 'cap', message: 'The Librarian is resting for today. Back tomorrow.' });
    } catch {}
  }

  const b = await body(req, 48000);
  const history = (Array.isArray(b.messages) ? b.messages : []).slice(-12)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  while (history.length && history[0].role !== 'user') history.shift();
  if (!history.length || history[history.length - 1].role !== 'user') return send(res, 400, { error: 'bad messages' });
  const messages = history.reduce((a, m) => { const l = a[a.length - 1]; if (l && l.role === m.role) l.content += '\n\n' + m.content; else a.push({ ...m }); return a; }, []);
  const ctx = typeof b.book === 'string' && BYID.get(b.book);
  if (ctx) messages[messages.length - 1].content = `(The reader is looking at ${ctx.t} by ${ctx.a}, id ${ctx.id}.)\n\n` + messages[messages.length - 1].content;

  const { rdr, text: readerSys } = buildReaderPromptBlock(b.reader);
  const wantStream = b.stream === true;

  await refresh(db);
  if (countUsage) await countUsage('chat');

  const seen = new Set();
  const sysBlocks = [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }];
  if (readerSys) sysBlocks.push({ type: 'text', text: readerSys });

  const baseParams = {
    model: s.chatModel || 'claude-sonnet-5-5',
    max_tokens: 1800,
    thinking: { type: 'disabled' },
    system: sysBlocks,
    tools: TOOLS,
  };

  if (wantStream) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'cross-origin-resource-policy': 'same-origin',
    });
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 55000);
    res.on('close', () => ac.abort());
    const emit = obj => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(obj)}\n\n`); };

    let text = '';
    try {
      for (let round = 0; round <= MAX_ROUNDS; round++) {
        const payload = { ...baseParams, messages, ...(round === MAX_ROUNDS ? { tool_choice: { type: 'none' } } : {}) };
        let roundText = '';
        const r = await streamAnthropicRound(key, payload, ac.signal, delta => {
          const cleanDelta = delta.replace(/\u2014/g, ', ');
          roundText += cleanDelta;
          emit({ type: 'delta', text: cleanDelta });
        });
        if (r.stop_reason === 'refusal') { text = 'I cannot help with that one, but ask me about any book in the library.'; break; }
        const content = Array.isArray(r.content) ? r.content : [];
        const uses = content.filter(c => c.type === 'tool_use');
        text = roundText || content.filter(c => c.type === 'text').map(c => c.text).join('');
        if (r.stop_reason !== 'tool_use' || !uses.length) break;
        emit({ type: 'status', text: 'Scanning Story DNA shelves...' });
        messages.push({ role: 'assistant', content });
        messages.push({
          role: 'user',
          content: uses.map(u => {
            let out;
            try { out = runTool(u.name, u.input || {}, seen, rdr); } catch (e) { out = { error: 'tool failed' }; console.error('librarian tool', u.name, e.message); }
            return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out), ...(out.error ? { is_error: true } : {}) };
          }),
        });
      }
      const { reply, books } = finalizeReplyText(text);
      emit({ type: 'done', reply, books });
    } catch (e) {
      if (!ac.signal.aborted) {
        console.error('librarian stream', e.status || '', e.message);
        emit({ type: 'error', message: e.status === 429 ? 'The Librarian is busy. Try again in a moment.' : 'Something went wrong on my side. Try that again?' });
      }
    } finally {
      clearTimeout(timer);
      if (!res.writableEnded) res.end();
    }
    return;
  }

  let text = '';
  try {
    for (let round = 0; round <= MAX_ROUNDS; round++) {
      const payload = { ...baseParams, messages, ...(round === MAX_ROUNDS ? { tool_choice: { type: 'none' } } : {}) };
      const r = await callAnthropicMessages(key, payload);
      if (r.stop_reason === 'refusal') { text = 'I cannot help with that one, but ask me about any book in the library.'; break; }
      const content = Array.isArray(r.content) ? r.content : [];
      const uses = content.filter(c => c.type === 'tool_use');
      text = content.filter(c => c.type === 'text').map(c => c.text).join('');
      if (r.stop_reason !== 'tool_use' || !uses.length) break;
      messages.push({ role: 'assistant', content: content.filter(c => c.type === 'text' || c.type === 'tool_use') });
      messages.push({
        role: 'user',
        content: uses.map(u => {
          let out;
          try { out = runTool(u.name, u.input || {}, seen, rdr); } catch (e) { out = { error: 'tool failed' }; console.error('librarian tool', u.name, e.message); }
          return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out), ...(out.error ? { is_error: true } : {}) };
        }),
      });
    }
  } catch (e) {
    console.error('librarian', e.status || '', e.message);
    if (e.status === 429) return send(res, 429, { error: 'busy', message: 'The Librarian is busy. Try again in a moment.' });
    return send(res, 502, { error: 'model' });
  }

  const { reply, books } = finalizeReplyText(text);
  send(res, 200, { reply, books });
}

export { runTool as _runTool };
export const librarianInfo = () => ({ books: BOOKS.length, genes: LIB.genes.length });
