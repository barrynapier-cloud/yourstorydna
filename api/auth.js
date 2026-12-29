// Reader Google OAuth accounts, cloud Story DNA sync, Public DNA Passports (/u/<handle>),
// Real Friend Shelves, and 1-tap Book Passing Inbox for yourstorydna.com.
import crypto from 'node:crypto';
import { LIB, findBook } from './chat.js';

export const USER_SID = 'sdna_user';
const BOOK_BY_ID = new Map(LIB.books.map(b => [b.id, b]));
const RESERVED_HANDLES = new Set([
  'admin', 'api', 'art', 'data', 'login', 'logout', 'me', 'u', 'user', 'users',
  'books', 'genes', 'vibes', 'friends', 'inbox', 'passport', 'share', 'splice',
  'about', 'privacy', 'terms', 'help', 'support', 'root', 'system', 'null', 'undefined',
]);

const VALID_ROLES = new Set(['netrunner', 'marine', 'captain', 'xeno', 'relic', 'ronin', 'seer', 'ghost']);
const VALID_LOOKS = new Set(['m', 'f', 'n']);
const VALID_GRADES = new Set(['cine', 'neon', 'noir', 'pulp', 'cryo']);
const VALID_VERD = new Set(['must', 'days', 'brain', '3am', 'turner', 'wrecked', 'guilty', 'slowworth', 'hype', 'slog', 'notme', 'quit']);

const ROLE_NAMES = {
  netrunner: 'Netrunner', marine: 'Void Marine', captain: 'Starship Captain', xeno: 'Xenobiologist',
  relic: 'Relic Hunter', ronin: 'Chrome Ronin', seer: 'Void Seer', ghost: 'Ghost Upload',
};
const RARITY = [[1, 'Common'], [2, 'Uncommon'], [4, 'Rare'], [6, 'Epic'], [8, 'Legendary'], [11, 'Mythic']];

function hashStr(s) {
  let h = 2166136261;
  for (const c of String(s || '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const isBookId = s => typeof s === 'string' && /^[a-z0-9-]{2,180}$/.test(s);
const cleanArr = (arr, pred, max) => [...new Set((Array.isArray(arr) ? arr : []).filter(pred))].slice(0, max);

export function sanitizeState(raw, tagSet, sanitizeBookFn) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const books = cleanArr(s.books, isBookId, 2000);
  const bookSet = new Set(books);
  const now = cleanArr(s.now, id => isBookId(id) && !bookSet.has(id), 40);
  const q = cleanArr(s.q, id => isBookId(id) && !bookSet.has(id), 2000);
  const off = cleanArr(s.off, id => isBookId(id) && bookSet.has(id), 2000);
  const nope = cleanArr(s.nope, isBookId, 2000);

  const seen = {};
  if (s.seen && typeof s.seen === 'object' && !Array.isArray(s.seen)) {
    for (const k of Object.keys(s.seen).slice(0, 2500)) {
      if (isBookId(k) && s.seen[k]) seen[k] = 1;
    }
  }

  const love = {};
  if (s.love && typeof s.love === 'object' && !Array.isArray(s.love)) {
    for (const k of Object.keys(s.love).slice(0, 8000)) {
      if (!s.love[k]) continue;
      const parts = k.split('|');
      if (parts.length === 2 && isBookId(parts[0]) && tagSet.has(parts[1])) love[k] = 1;
    }
  }

  const v = {};
  if (s.v && typeof s.v === 'object' && !Array.isArray(s.v)) {
    for (const k of Object.keys(s.v).slice(0, 2500)) {
      if (!isBookId(k)) continue;
      const vals = cleanArr(s.v[k], x => VALID_VERD.has(x), 2);
      if (vals.length) v[k] = vals;
    }
  }

  const notes = {};
  if (s.notes && typeof s.notes === 'object' && !Array.isArray(s.notes)) {
    for (const k of Object.keys(s.notes).slice(0, 800)) {
      if (!isBookId(k) || typeof s.notes[k] !== 'string') continue;
      const txt = s.notes[k].replace(/\u2014/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 280);
      if (txt) notes[k] = txt;
    }
  }

  const mix = cleanArr(s.mix, t => tagSet.has(t), 8);
  const mixOn = !!s.mixOn;

  let me = null;
  if (s.me && typeof s.me === 'object' && !Array.isArray(s.me)) {
    const m = s.me;
    const photo = typeof m.photo === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{10,280000}$/.test(m.photo) ? m.photo : '';
    me = {
      name: String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 24),
      who: ['man', 'woman', 'nb', 'skip', ''].includes(m.who) ? m.who : '',
      age: String(m.age || '').slice(0, 20),
      genes: cleanArr(m.genes, t => tagSet.has(t), 8),
      role: VALID_ROLES.has(m.role) ? m.role : 'seer',
      look: VALID_LOOKS.has(m.look) ? m.look : 'n',
      hue: typeof m.hue === 'number' && Number.isFinite(m.hue) ? Math.max(0, Math.min(360, Math.round(m.hue))) : 190,
      grade: VALID_GRADES.has(m.grade) ? m.grade : 'cine',
      origin: String(m.origin || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      bio: String(m.bio || '').replace(/\s+/g, ' ').trim().slice(0, 220),
      scene: typeof m.scene === 'string' && tagSet.has(m.scene) ? m.scene : '',
      eq: cleanArr(m.eq, x => typeof x === 'string' && /^[a-z0-9_]+:[012]$/.test(x), 4),
      ...(photo ? { photo } : {}),
      at: typeof m.at === 'number' && m.at > 0 ? Math.round(m.at) : Date.now(),
    };
  }

  let custom = [];
  if (Array.isArray(s.custom) && sanitizeBookFn) {
    for (const c of s.custom.slice(0, 150)) {
      if (c && typeof c.id === 'string') {
        const cl = sanitizeBookFn(c.id, c);
        if (cl) custom.push(cl);
      }
    }
  }

  return {
    books, now, q, off, nope, seen, love, v, notes, mix, mixOn,
    ...(me ? { me } : {}),
    ...(custom.length ? { custom } : {}),
    step: books.length ? 'play' : (s.step === 'play' ? 'play' : ''),
    ikSkip: s.ikSkip ? 1 : 0,
    updatedAt: Date.now(),
  };
}

export function mergeStates(cloudRaw, localRaw, tagSet, sanitizeBookFn) {
  const cloud = sanitizeState(cloudRaw, tagSet, sanitizeBookFn);
  const local = sanitizeState(localRaw, tagSet, sanitizeBookFn);
  const books = [...new Set([...cloud.books, ...local.books])].slice(0, 2000);
  const bookSet = new Set(books);
  const now = [...new Set([...(local.now || []), ...(cloud.now || [])])].filter(id => !bookSet.has(id)).slice(0, 40);
  const q = [...new Set([...cloud.q, ...local.q])].filter(id => !bookSet.has(id)).slice(0, 2000);
  const off = [...new Set([...cloud.off, ...local.off])].filter(id => bookSet.has(id)).slice(0, 2000);
  const nope = [...new Set([...cloud.nope, ...local.nope])].filter(id => !bookSet.has(id)).slice(0, 2000);
  const seen = { ...local.seen, ...cloud.seen };
  const love = { ...local.love, ...cloud.love };
  const v = { ...local.v, ...cloud.v };
  const notes = { ...(cloud.notes || {}), ...(local.notes || {}) };
  const mix = cloud.mix.length ? cloud.mix : local.mix;
  const mixOn = cloud.mixOn || local.mixOn;
  const me = cloud.me || local.me || null;
  const byCid = new Map();
  for (const b of [...(local.custom || []), ...(cloud.custom || [])]) byCid.set(b.id, b);
  return {
    books, now, q, off, nope, seen, love, v, notes, mix, mixOn,
    ...(me ? { me } : {}),
    ...(byCid.size ? { custom: [...byCid.values()].slice(0, 150) } : {}),
    step: books.length ? 'play' : '',
    ikSkip: (cloud.ikSkip || local.ikSkip || me || books.length) ? 1 : 0,
    updatedAt: Date.now(),
  };
}

export function computeSummaryFromState(state, tagSet) {
  const st = state && typeof state === 'object' ? state : {};
  const books = Array.isArray(st.books) ? st.books : [];
  const offSet = new Set(Array.isArray(st.off) ? st.off : []);
  const love = st.love && typeof st.love === 'object' ? st.love : {};
  const weights = {};
  let lovedCount = 0;

  for (const k of Object.keys(love)) {
    if (!love[k]) continue;
    const [bid, tag] = k.split('|');
    if (books.includes(bid) && tagSet.has(tag)) {
      lovedCount++;
      weights[tag] = (weights[tag] || 0) + (offSet.has(bid) ? 0.35 : 1.2);
    }
  }
  for (const id of books) {
    const b = BOOK_BY_ID.get(id);
    if (!b || !Array.isArray(b.g)) continue;
    for (const g of b.g) {
      if (tagSet.has(g) && !g.startsWith('vibe_')) weights[g] = (weights[g] || 0) + (offSet.has(id) ? 0.1 : 0.3);
    }
  }
  if (st.me && Array.isArray(st.me.genes)) {
    for (const t of st.me.genes) if (tagSet.has(t)) weights[t] = (weights[t] || 0) + 0.6;
  }

  const topGenes = Object.entries(weights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(e => e[0]);

  const vObj = st.v && typeof st.v === 'object' ? st.v : {};
  const vCount = Object.values(vObj).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
  const nowCount = Array.isArray(st.now) ? st.now.length : 0;
  const noteCount = st.notes && typeof st.notes === 'object' ? Object.keys(st.notes).length : 0;
  const xp = books.length * 100 + lovedCount * 25 + vCount * 15 + nowCount * 35 + noteCount * 15 + (Array.isArray(st.q) ? st.q.length : 0) * 5;
  const lv = 1 + Math.floor(Math.sqrt(xp / 120));
  let rar = 'Common';
  for (const [minLv, label] of RARITY) if (lv >= minLv) rar = label;
  const roleName = (st.me && ROLE_NAMES[st.me.role]) || 'Voyager';

  return { booksCount: books.length, nowCount, xp, lv, rar, roleName, topGenes };
}

export function friendProfileFromRow(row, tagSet) {
  const st = row.state || {};
  const sum = computeSummaryFromState(st, tagSet);
  const books = Array.isArray(st.books) ? st.books : [];
  const nowIds = Array.isArray(st.now) ? st.now : [];
  const readingNow = nowIds.slice(0, 3).map(id => {
    const b = findBook(id);
    return b ? { id: b.id, t: b.t, a: b.a } : null;
  }).filter(Boolean);
  return {
    id: row.handle,
    uid: row.id,
    handle: row.handle,
    name: row.name || row.handle,
    picture: row.picture || '',
    hue: (hashStr(row.handle) % 300) + 30,
    taste: sum.topGenes.length ? sum.topGenes.slice(0, 5) : ['literary', 'space_opera', 'mystery_puzzle'],
    favs: books.slice(0, 24),
    readingNow,
    booksCount: sum.booksCount,
    lv: sum.lv,
    rar: sum.rar,
    roleName: sum.roleName,
  };
}

export function buildPublicPassport(row, tagSet) {
  const st = row.state || {};
  const sum = computeSummaryFromState(st, tagSet);
  const books = (Array.isArray(st.books) ? st.books : []).slice(0, 24);
  const nowIds = (Array.isArray(st.now) ? st.now : []).slice(0, 8);
  const vMap = st.v && typeof st.v === 'object' ? st.v : {};
  const notesMap = st.notes && typeof st.notes === 'object' ? st.notes : {};
  const favBooks = books.map(id => {
    const b = findBook(id);
    const verdicts = Array.isArray(vMap[id]) ? vMap[id].slice(0, 2) : [];
    const note = typeof notesMap[id] === 'string' ? notesMap[id].slice(0, 240) : '';
    return b
      ? { id: b.id, t: b.t, a: b.a, y: b.y, cv: b.cv, cu: b.cu, ...(verdicts.length ? { verdicts } : {}), ...(note ? { note } : {}) }
      : { id, t: id, a: '', ...(verdicts.length ? { verdicts } : {}), ...(note ? { note } : {}) };
  });
  const readingNow = nowIds.map(id => {
    const b = findBook(id);
    const note = typeof notesMap[id] === 'string' ? notesMap[id].slice(0, 240) : '';
    return b
      ? { id: b.id, t: b.t, a: b.a, y: b.y, cv: b.cv, cu: b.cu, ...(note ? { note } : {}) }
      : { id, t: id, a: '', ...(note ? { note } : {}) };
  });
  const me = st.me ? { ...st.me } : null;
  if (me && me.photo) delete me.photo; // keep passport JSON crisp and privacy-safe
  const genes = sum.topGenes.length ? sum.topGenes : ['literary', 'cyberpunk', 'weird_bio'];
  const spliceToken = [
    String(row.name || row.handle).slice(0, 22),
    sum.roleName.slice(0, 26),
    books.slice(0, 8).join(','),
    genes.slice(0, 6).join(','),
  ].join('~');

  return {
    handle: row.handle,
    name: row.name || row.handle,
    picture: row.picture || '',
    joinedAt: +new Date(row.created_at),
    lv: sum.lv,
    xp: sum.xp,
    rar: sum.rar,
    title: sum.roleName,
    booksCount: sum.booksCount,
    topGenes: genes,
    readingNow,
    books: favBooks,
    favTitles: favBooks.slice(0, 3).map(b => b.t).filter(Boolean),
    me,
    spliceToken,
  };
}

async function allocateHandle(db, rawBase) {
  let base = String(rawBase || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 18);
  if (base.length < 3 || RESERVED_HANDLES.has(base)) base = 'reader' + crypto.randomInt(100, 999);
  for (let i = 0; i < 30; i++) {
    const cand = i === 0 ? base : `${base.slice(0, 18)}${i === 1 ? crypto.randomInt(2, 99) : crypto.randomInt(100, 9999)}`;
    if (RESERVED_HANDLES.has(cand)) continue;
    const r = await db.query('SELECT 1 FROM site_users WHERE lower(handle) = lower($1) LIMIT 1', [cand]);
    if (!r.rows.length) return cand;
  }
  return 'reader' + crypto.randomBytes(3).toString('hex');
}

export async function currentReader(req, db, cookiesFn) {
  if (!db) return null;
  const tok = cookiesFn(req)[USER_SID];
  if (!tok || tok.length > 128) return null;
  const hash = crypto.createHash('sha256').update(tok).digest('hex');
  const r = await db.query(
    `SELECT u.* FROM site_user_sessions s
     JOIN site_users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now() AND u.blocked = false
     LIMIT 1`,
    [hash]
  );
  return r.rows[0] || null;
}

async function loadFriendsAndInbox(db, userId, tagSet) {
  const fr = await db.query(
    `SELECT u.id, u.handle, u.name, u.picture, u.state
     FROM site_friends f
     JOIN site_users u ON u.id = f.friend_id
     WHERE f.user_id = $1 AND u.blocked = false
     ORDER BY f.created_at DESC LIMIT 200`,
    [userId]
  );
  const ib = await db.query(
    `SELECT i.id, i.book_id, i.note, i.created_at, u.handle AS from_handle, u.name AS from_name, u.picture AS from_picture
     FROM site_inbox i
     JOIN site_users u ON u.id = i.from_user_id
     WHERE i.to_user_id = $1 AND i.dismissed = false AND u.blocked = false
     ORDER BY i.created_at DESC LIMIT 50`,
    [userId]
  );
  const friends = fr.rows.map(r => friendProfileFromRow(r, tagSet));
  const inbox = ib.rows.map(r => {
    const bk = findBook(r.book_id);
    return {
      id: Number(r.id),
      bookId: r.book_id,
      bookTitle: bk ? bk.t : r.book_id,
      bookAuthor: bk ? bk.a : '',
      note: r.note || '',
      at: +new Date(r.created_at),
      fromHandle: r.from_handle,
      fromName: r.from_name,
      fromPicture: r.from_picture || '',
    };
  });
  return { friends, inbox };
}

export async function getPassportByHandle(db, handle, tagSet) {
  if (!db || typeof handle !== 'string') return null;
  const cleanH = handle.trim().replace(/^@/, '');
  if (!/^[a-z0-9][a-z0-9_-]{1,24}$/i.test(cleanH)) return null;
  const r = await db.query(
    `SELECT id, handle, name, picture, state, created_at
     FROM site_users
     WHERE lower(handle) = lower($1) AND is_public = true AND blocked = false
     LIMIT 1`,
    [cleanH]
  );
  if (!r.rows[0]) return null;
  return buildPublicPassport(r.rows[0], tagSet);
}

let pulseCache = { at: 0, data: null };
export async function getCommunityPulse(db, tagSet) {
  if (pulseCache.data && Date.now() - pulseCache.at < 45000) return pulseCache.data;
  const fallbackGenes = ['first_contact', 'deep_time', 'mystery_puzzle', 'dark_academia', 'cyberpunk', 'folk_horror', 'epic_fantasy', 'noir_detective'];
  if (!db) {
    return { readers: [], recentBooks: [], topGenes: fallbackGenes };
  }
  const [uRes, bRes] = await Promise.all([
    db.query(`SELECT id, handle, name, picture, state, created_at FROM site_users WHERE is_public = true AND blocked = false ORDER BY last_seen_at DESC LIMIT 24`),
    db.query(`SELECT data FROM site_books ORDER BY created_at DESC LIMIT 8`).catch(() => ({ rows: [] })),
  ]);
  const geneTally = new Map();
  const actBooks = [];
  const seenBook = new Set();

  const readers = uRes.rows
    .map(r => friendProfileFromRow(r, tagSet))
    .sort((a, b) => (b.booksCount + (b.readingNow?.length || 0) * 2) - (a.booksCount + (a.readingNow?.length || 0) * 2))
    .slice(0, 10);

  for (const r of uRes.rows) {
    const st = r.state || {};
    const sum = computeSummaryFromState(st, tagSet);
    for (const g of sum.topGenes) geneTally.set(g, (geneTally.get(g) || 0) + 1);
    for (const id of [...(st.now || []), ...(st.books || [])].slice(0, 4)) {
      if (seenBook.has(id)) continue;
      const bk = findBook(id);
      if (bk) {
        seenBook.add(id);
        actBooks.push({ id: bk.id, t: bk.t, a: bk.a, kind: (st.now || []).includes(id) ? 'reading' : 'sequenced', byHandle: r.handle });
      }
    }
  }
  for (const row of bRes.rows) {
    const d = row.data;
    if (d && d.id && d.t && !seenBook.has(d.id)) {
      seenBook.add(d.id);
      actBooks.push({ id: d.id, t: d.t, a: d.a || '', kind: 'researched', byHandle: '' });
    }
  }
  const rankedGenes = [...geneTally.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  for (const fg of fallbackGenes) if (!rankedGenes.includes(fg)) rankedGenes.push(fg);

  const data = {
    readers,
    recentBooks: actBooks.slice(0, 8),
    topGenes: rankedGenes.slice(0, 8),
  };
  pulseCache = { at: Date.now(), data };
  return data;
}

const VALID_VERDICTS = new Set(['must', 'days', 'brain', '3am', 'turner', 'wrecked', 'guilty', 'slowworth', 'hype', 'slog', 'notme', 'quit']);
export async function getPublicBookNotes(db, bookId, tagSet) {
  if (!db || !isBookId(bookId)) return [];
  const r = await db.query(
    `SELECT handle, name, picture, state
     FROM site_users
     WHERE is_public = true AND blocked = false
       AND (
         (jsonb_typeof(state->'notes') = 'object' AND (state->'notes') ? $1)
         OR (jsonb_typeof(state->'v') = 'object' AND (state->'v') ? $1)
       )
     ORDER BY last_seen_at DESC
     LIMIT 16`,
    [bookId]
  );
  return r.rows.map(row => {
    const st = row.state || {};
    const sum = computeSummaryFromState(st, tagSet);
    const rawNote = st.notes && typeof st.notes[bookId] === 'string' ? st.notes[bookId] : '';
    const note = rawNote.replace(/\u2014/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 240);
    const verdicts = st.v && Array.isArray(st.v[bookId])
      ? st.v[bookId].filter(v => typeof v === 'string' && (VALID_VERDICTS.has(v) || /^[a-z_]{2,20}$/.test(v))).slice(0, 2)
      : [];
    const status = Array.isArray(st.now) && st.now.includes(bookId)
      ? 'reading'
      : Array.isArray(st.books) && st.books.includes(bookId)
        ? 'read'
        : 'queued';
    if (!note && !verdicts.length) return null;
    return {
      handle: row.handle,
      name: row.name || row.handle,
      picture: row.picture || '',
      hue: (hashStr(row.handle) % 300) + 30,
      lv: sum.lv,
      roleName: sum.roleName,
      status,
      verdicts,
      note,
    };
  }).filter(Boolean);
}

export async function handleReaderRoutes(req, res, ctx) {
  const { path, parsedUrl, ip, db, ensure, send, body, limited, checkSameOrigin, cookies, verifyGoogle, getGoogleClientId, tagSet, sanitizeBookPayload, allowLocal } = ctx;
  const M = req.method;

  if (M !== 'GET' && M !== 'HEAD' && !checkSameOrigin(req)) return send(res, 403, { error: 'forbidden' });

  // Public read-only book margin notes route degrades gracefully to empty list when DB is offline
  const bnm0 = path.match(/^\/api\/book-notes\/([a-z0-9-]{2,180})$/);
  if (bnm0 && M === 'GET') {
    if (limited(ip, 'bnotes', 300)) return send(res, 429, { error: 'rate' });
    if (!db || !(await ensure())) return send(res, 200, { bookId: bnm0[1], notes: [] });
    const notes = await getPublicBookNotes(db, bnm0[1], tagSet);
    return send(res, 200, { bookId: bnm0[1], notes });
  }

  if (!db || !(await ensure())) return send(res, 503, { error: 'unavailable' });

  const cid = await getGoogleClientId();
  const cookieAttrs = maxAge => `${USER_SID}=${maxAge ? '' : ''}; HttpOnly; ${allowLocal ? '' : 'Secure; '}SameSite=Lax; Path=/; Max-Age=${maxAge}`;

  // 1. GET /api/auth/me
  if (path === '/api/auth/me' && M === 'GET') {
    const me = await currentReader(req, db, cookies);
    if (!me) return send(res, 200, { googleClientId: cid || null, signedIn: false, user: null });
    const { friends, inbox } = await loadFriendsAndInbox(db, me.id, tagSet);
    return send(res, 200, {
      googleClientId: cid || null,
      signedIn: true,
      user: { id: me.id, email: me.email, name: me.name, handle: me.handle, picture: me.picture, isPublic: me.is_public },
      state: me.state || {},
      friends,
      inbox,
    });
  }

  // 2. POST /api/auth/google
  if (path === '/api/auth/google' && M === 'POST') {
    if (limited(ip, 'ul', 20)) return send(res, 429, { error: 'rate', message: 'Too many sign-in attempts. Wait a few minutes.' });
    if (!cid) return send(res, 503, { error: 'notconfigured', message: 'Google Sign-In client ID is not configured yet.' });
    const b = await body(req, 360000);
    let claims = null;
    try { claims = await verifyGoogle(b.credential, cid); } catch (e) { console.error('reader google verify', e.message); }
    if (!claims || !claims.sub || !claims.email) return send(res, 401, { error: 'auth', message: 'Google sign-in could not be verified.' });

    const sub = String(claims.sub).slice(0, 128);
    const email = String(claims.email).toLowerCase().slice(0, 200);
    const gName = String(claims.name || email.split('@')[0] || 'Reader').replace(/\s+/g, ' ').trim().slice(0, 80);
    const pic = typeof claims.picture === 'string' && /^https:\/\//.test(claims.picture) ? claims.picture.slice(0, 400) : '';

    const ex = await db.query('SELECT * FROM site_users WHERE google_sub = $1 OR lower(email) = lower($2) LIMIT 1', [sub, email]);
    let userRow = ex.rows[0];
    if (userRow && userRow.blocked) return send(res, 403, { error: 'blocked', message: 'This account has been suspended.' });

    if (!userRow) {
      const uid = 'u_' + crypto.randomBytes(9).toString('hex');
      const handle = await allocateHandle(db, claims.given_name || gName.split(' ')[0] || email.split('@')[0]);
      const initState = sanitizeState(b.localState, tagSet, sanitizeBookPayload);
      if (initState.me && !initState.me.name) initState.me.name = gName.slice(0, 24);
      const ins = await db.query(
        `INSERT INTO site_users(id, google_sub, email, handle, name, picture, state)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [uid, sub, email, handle, gName, pic, initState]
      );
      userRow = ins.rows[0];
    } else {
      const merged = mergeStates(userRow.state, b.localState, tagSet, sanitizeBookPayload);
      const upd = await db.query(
        `UPDATE site_users
         SET google_sub = $2, email = $3, picture = CASE WHEN $4 <> '' THEN $4 ELSE picture END, state = $5, last_seen_at = now()
         WHERE id = $1 RETURNING *`,
        [userRow.id, sub, email, pic, merged]
      );
      userRow = upd.rows[0];
    }

    // Optional auto-friend if reader signed in from a friend's invite handle
    if (typeof b.inviteHandle === 'string' && b.inviteHandle.trim()) {
      const inv = await db.query('SELECT id FROM site_users WHERE lower(handle) = lower($1) AND id <> $2 AND blocked = false LIMIT 1', [b.inviteHandle.trim().replace(/^@/, ''), userRow.id]);
      if (inv.rows[0]) {
        const fid = inv.rows[0].id;
        await db.query('INSERT INTO site_friends(user_id, friend_id) VALUES ($1,$2),($2,$1) ON CONFLICT DO NOTHING', [userRow.id, fid]);
      }
    }

    const rawTok = crypto.randomBytes(32).toString('base64url');
    const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
    await db.query(`INSERT INTO site_user_sessions(id, user_id, expires_at) VALUES ($1,$2, now() + interval '90 days')`, [tokHash, userRow.id]);
    await db.query('DELETE FROM site_user_sessions WHERE expires_at < now()').catch(() => {});

    const { friends, inbox } = await loadFriendsAndInbox(db, userRow.id, tagSet);
    const setCookie = `${USER_SID}=${rawTok}; HttpOnly; ${allowLocal ? '' : 'Secure; '}SameSite=Lax; Path=/; Max-Age=7776000`;
    return send(res, 200, {
      ok: true,
      user: { id: userRow.id, email: userRow.email, name: userRow.name, handle: userRow.handle, picture: userRow.picture, isPublic: userRow.is_public },
      state: userRow.state,
      friends,
      inbox,
    }, { 'set-cookie': setCookie });
  }

  // 3. POST /api/auth/logout
  if (path === '/api/auth/logout' && M === 'POST') {
    const tok = cookies(req)[USER_SID];
    if (tok && tok.length <= 128) {
      const hash = crypto.createHash('sha256').update(tok).digest('hex');
      await db.query('DELETE FROM site_user_sessions WHERE id = $1', [hash]);
    }
    return send(res, 200, { ok: true }, { 'set-cookie': cookieAttrs(0) });
  }

  // 4. GET /api/passport/:handle (public, no auth required)
  const pm = path.match(/^\/api\/passport\/([^/]+)$/);
  if (pm && M === 'GET') {
    if (limited(ip, 'pp', 240)) return send(res, 429, { error: 'rate' });
    let handle = '';
    try { handle = decodeURIComponent(pm[1]); } catch { return send(res, 400, { error: 'bad handle' }); }
    const passport = await getPassportByHandle(db, handle, tagSet);
    if (!passport) return send(res, 404, { error: 'not found' });
    return send(res, 200, { passport });
  }

  // 4b. GET /api/pulse (public community pulse: active public passports, trending genes, newly sequenced/researched books)
  if (path === '/api/pulse' && M === 'GET') {
    if (limited(ip, 'pulse', 180)) return send(res, 429, { error: 'rate' });
    const pulse = await getCommunityPulse(db, tagSet);
    return send(res, 200, pulse);
  }

  // All remaining routes require an active signed-in reader session
  const me = await currentReader(req, db, cookies);
  if (!me) return send(res, 401, { error: 'auth' });

  // 5. PUT /api/me/state (cloud genome sync)
  if (path === '/api/me/state' && M === 'PUT') {
    if (limited(ip, 'sync', 240)) return send(res, 429, { error: 'rate' });
    const b = await body(req, 380000);
    const clean = sanitizeState(b.state, tagSet, sanitizeBookPayload);
    await db.query('UPDATE site_users SET state = $2, last_seen_at = now() WHERE id = $1', [me.id, clean]);
    return send(res, 200, { ok: true, updatedAt: clean.updatedAt });
  }

  // 6. PUT /api/me/profile (customize @handle, display name, public passport visibility)
  if (path === '/api/me/profile' && M === 'PUT') {
    if (limited(ip, 'prof', 30)) return send(res, 429, { error: 'rate' });
    const b = await body(req, 4000);
    let nextHandle = me.handle;
    if (typeof b.handle === 'string') {
      const h = b.handle.trim().toLowerCase().replace(/^@/, '');
      if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(h) || RESERVED_HANDLES.has(h)) {
        return send(res, 400, { error: 'bad_handle', message: 'Handle must be 3 to 24 lowercase letters, numbers, hyphens, or underscores.' });
      }
      if (h !== me.handle.toLowerCase()) {
        const dup = await db.query('SELECT 1 FROM site_users WHERE lower(handle) = lower($1) AND id <> $2 LIMIT 1', [h, me.id]);
        if (dup.rows.length) return send(res, 409, { error: 'taken', message: 'That @handle is already taken.' });
        nextHandle = h;
      }
    }
    const nextName = typeof b.name === 'string' && b.name.trim() ? b.name.replace(/\s+/g, ' ').trim().slice(0, 60) : me.name;
    const nextPub = typeof b.isPublic === 'boolean' ? b.isPublic : me.is_public;
    const r = await db.query(
      'UPDATE site_users SET handle = $2, name = $3, is_public = $4, last_seen_at = now() WHERE id = $1 RETURNING id, email, name, handle, picture, is_public',
      [me.id, nextHandle, nextName, nextPub]
    );
    const u = r.rows[0];
    return send(res, 200, { ok: true, user: { id: u.id, email: u.email, name: u.name, handle: u.handle, picture: u.picture, isPublic: u.is_public } });
  }

  // 7. GET /api/friends/search?q=
  if (path === '/api/friends/search' && M === 'GET') {
    if (limited(ip, 'fs', 120)) return send(res, 429, { error: 'rate' });
    const q = String(parsedUrl.searchParams.get('q') || '').trim().replace(/^@/, '').slice(0, 60);
    const r = q.length >= 2
      ? await db.query(
          `SELECT id, handle, name, picture, state FROM site_users
           WHERE id <> $1 AND is_public = true AND blocked = false
             AND (lower(handle) LIKE lower($2) OR lower(name) LIKE lower($2))
           ORDER BY (lower(handle) = lower($3)) DESC, last_seen_at DESC LIMIT 16`,
          [me.id, `%${q.replace(/[%_]/g, '')}%`, q]
        )
      : await db.query(
          `SELECT id, handle, name, picture, state FROM site_users
           WHERE id <> $1 AND is_public = true AND blocked = false
           ORDER BY last_seen_at DESC LIMIT 12`,
          [me.id]
        );
    return send(res, 200, { readers: r.rows.map(row => friendProfileFromRow(row, tagSet)) });
  }

  // 8. POST /api/friends/add { handle }
  if (path === '/api/friends/add' && M === 'POST') {
    if (limited(ip, 'fa', 60)) return send(res, 429, { error: 'rate' });
    const b = await body(req, 2000);
    const h = String(b.handle || '').trim().replace(/^@/, '').slice(0, 30);
    const target = await db.query('SELECT id, handle, name FROM site_users WHERE lower(handle) = lower($1) AND id <> $2 AND blocked = false LIMIT 1', [h, me.id]);
    if (!target.rows[0]) return send(res, 404, { error: 'not found', message: 'No reader found with that @handle.' });
    await db.query('INSERT INTO site_friends(user_id, friend_id) VALUES ($1,$2),($2,$1) ON CONFLICT DO NOTHING', [me.id, target.rows[0].id]);
    const { friends } = await loadFriendsAndInbox(db, me.id, tagSet);
    return send(res, 200, { ok: true, friends });
  }

  // 9. DELETE /api/friends/:handle
  const fm = path.match(/^\/api\/friends\/([^/]+)$/);
  if (fm && M === 'DELETE') {
    let h = '';
    try { h = decodeURIComponent(fm[1]).replace(/^@/, ''); } catch { return send(res, 400, { error: 'bad handle' }); }
    const target = await db.query('SELECT id FROM site_users WHERE lower(handle) = lower($1) LIMIT 1', [h]);
    if (target.rows[0]) {
      await db.query('DELETE FROM site_friends WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)', [me.id, target.rows[0].id]);
    }
    const { friends } = await loadFriendsAndInbox(db, me.id, tagSet);
    return send(res, 200, { ok: true, friends });
  }

  // 10. POST /api/friends/send { toHandle, bookId, note }
  if (path === '/api/friends/send' && M === 'POST') {
    if (limited(ip, 'sendb', 40)) return send(res, 429, { error: 'rate' });
    const b = await body(req, 2500);
    const toH = String(b.toHandle || '').trim().replace(/^@/, '').slice(0, 30);
    const bookId = String(b.bookId || '').trim();
    const note = String(b.note || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!isBookId(bookId)) return send(res, 400, { error: 'bad book' });
    const target = await db.query('SELECT id, name, handle FROM site_users WHERE lower(handle) = lower($1) AND id <> $2 AND blocked = false LIMIT 1', [toH, me.id]);
    if (!target.rows[0]) return send(res, 404, { error: 'not found' });
    await db.query('INSERT INTO site_inbox(from_user_id, to_user_id, book_id, note) VALUES ($1,$2,$3,$4)', [me.id, target.rows[0].id, bookId, note]);
    return send(res, 200, { ok: true, to: target.rows[0].name });
  }

  // 11. POST /api/inbox/:id/dismiss
  const im = path.match(/^\/api\/inbox\/(\d+)\/dismiss$/);
  if (im && M === 'POST') {
    await db.query('UPDATE site_inbox SET dismissed = true WHERE id = $1 AND to_user_id = $2', [+im[1], me.id]);
    const { inbox } = await loadFriendsAndInbox(db, me.id, tagSet);
    return send(res, 200, { ok: true, inbox });
  }

  return send(res, 404, { error: 'not found' });
}
