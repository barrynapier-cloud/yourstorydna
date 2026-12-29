#!/usr/bin/env node
// Automated verification suite for yourstorydna (HTML/JS integrity, zero 404 probes, API security invariants).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// 1. Validate site/index.html, site/claude-shim.js, site/librarian.js, site/observatory.js JS syntax and security invariants
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const shim = fs.readFileSync(path.join(root, 'site/claude-shim.js'), 'utf8');
const librarian = fs.readFileSync(path.join(root, 'site/librarian.js'), 'utf8');
const observatory = fs.readFileSync(path.join(root, 'site/observatory.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'site/sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site/manifest.webmanifest'), 'utf8'));
new vm.Script(shim, { filename: 'claude-shim.js' });
new vm.Script(librarian, { filename: 'librarian.js' });
new vm.Script(observatory, { filename: 'observatory.js' });
new vm.Script(sw, { filename: 'sw.js' });
const authJs = fs.readFileSync(path.join(root, 'api/auth.js'), 'utf8');
const ogJs = fs.readFileSync(path.join(root, 'api/og.js'), 'utf8');
const chatJs = fs.readFileSync(path.join(root, 'api/chat.js'), 'utf8');
const serverJs = fs.readFileSync(path.join(root, 'api/server.js'), 'utf8');
const sqlMigration = fs.readFileSync(path.join(root, 'deploy/001_readers.sql'), 'utf8');
assert.equal((observatory.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in site/observatory.js');
assert.equal((librarian.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in site/librarian.js');
assert.equal((authJs.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in api/auth.js');
assert.equal((ogJs.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in api/og.js');
assert.equal((chatJs.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in api/chat.js');
assert.equal((serverJs.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in api/server.js');
assert.equal((sqlMigration.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in deploy/001_readers.sql');
assert.equal(manifest.display, 'standalone', 'Expected standalone PWA manifest');
assert.ok(fs.existsSync(path.join(root, 'site/icon-192.png')) && fs.existsSync(path.join(root, 'site/icon-512.png')), 'Missing PWA icon PNGs');
assert.ok(fs.existsSync(path.join(root, 'site/robots.txt')) && fs.existsSync(path.join(root, 'site/sitemap.xml')), 'Missing robots.txt or sitemap.xml');
assert.ok(Buffer.byteLength(html, 'utf8') < 575000, `Expected slimmed index.html < 575KB, got ${Buffer.byteLength(html, 'utf8')}`);
const extraCatalog = JSON.parse(fs.readFileSync(path.join(root, 'site/data/catalog_extra.json'), 'utf8'));
const extraWithPg = extraCatalog.filter(b => b && b.pg >= 30).length;
assert.ok(extraWithPg >= 2500, `Expected >= 2500 books with page counts in catalog_extra.json, got ${extraWithPg}`);

const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length, 1, 'Expected exactly 1 inline script block in site/index.html');
new vm.Script(scripts[0][1], { filename: 'site/index.html' });

assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'Missing CSP meta tag');
assert.ok(html.includes('name="referrer"'), 'Missing referrer policy meta tag');
assert.ok(!html.includes("i.src = 'covers/' + b.id + '.jpg'; d.append(i); return d;"), 'Eager unguarded /covers/*.jpg 404 probe still present');

const adminHtml = fs.readFileSync(path.join(root, 'site/admin/index.html'), 'utf8');
const adminScripts = [...adminHtml.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(adminScripts.length, 1, 'Expected 1 inline script block in site/admin/index.html');
new vm.Script(adminScripts[0][1], { filename: 'site/admin/index.html' });
assert.ok(adminHtml.includes('http-equiv="Content-Security-Policy"'), 'Missing CSP meta tag in site/admin/index.html');
assert.equal((adminHtml.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in site/admin/index.html');

// Ensure no em dashes exist in non-data UI script/template code (outside SEED/GENES/ABOUT/SAYS data blocks)
const afterDataIdx = html.indexOf('// ---- fx: shared');
assert.ok(afterDataIdx > 0, 'Missing fx section marker');
const uiSlice = html.slice(afterDataIdx);
assert.equal((uiSlice.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash (U+2014) in UI code');
assert.ok(!/(?<![/\w.-])u\/[A-Za-z0-9_-]{2,}|\/user\/[A-Za-z0-9_-]{2,}/.test(html), 'Found Reddit u/ username handle in site/index.html');

// 1a. Validate site/data/reader_dna.json integrity (evidenced Story DNA, zero em dashes, zero usernames, zero forbidden domains)
const readerDnaRaw = fs.readFileSync(path.join(root, 'site/data/reader_dna.json'), 'utf8');
assert.equal((readerDnaRaw.match(/\u2014/g) || []).length, 0, 'Found forbidden em dash in site/data/reader_dna.json');
assert.ok(!/(?<![/\w.-])u\/[A-Za-z0-9_-]{2,}|\/user\/[A-Za-z0-9_-]{2,}/.test(readerDnaRaw), 'Found username handle in site/data/reader_dna.json');
assert.ok(!/(goodreads\.com|amazon\.|amzn\.to|thestorygraph\.com|perplexity\.ai|annas-archive|libgen|z-lib|oceanofpdf)/i.test(readerDnaRaw), 'Found forbidden source URL in site/data/reader_dna.json');
const readerDna = JSON.parse(readerDnaRaw);
assert.ok(Object.keys(readerDna).length >= 200, `Expected >= 200 hydrated books in reader_dna.json, got ${Object.keys(readerDna).length}`);

// 1b. Unit-verify non-destructive cloud/local genome merge, privacy-safe Passport JSON, and Passport 1200x630 PNG OG card
const { mergeStates, buildPublicPassport } = await import(path.join(root, 'api/auth.js'));
const { renderOgPng, injectShareMeta } = await import(path.join(root, 'api/og.js'));
const tagSet = new Set(['cyberpunk', 'deep_time', 'first_contact', 'weird_bio', 'literary', 'space_opera']);
const merged = mergeStates(
  { books: ['hyperion', 'dune'], now: ['neuromancer', 'solaris'], q: ['neuromancer'], love: { 'hyperion|deep_time': 1 }, notes: { hyperion: 'Time Tombs forever.' } },
  { books: ['neuromancer', 'blindsight'], now: ['piranesi'], q: ['annihilation'], love: { 'blindsight|first_contact': 1 }, notes: { blindsight: 'Hardest first-contact idea ever.' }, me: { name: 'Barry', role: 'seer', genes: ['deep_time', 'cyberpunk'], photo: 'data:image/jpeg;base64,AAAA1234567890' } },
  tagSet,
  null
);
assert.deepEqual(merged.books, ['hyperion', 'dune', 'neuromancer', 'blindsight'], 'Expected non-destructive union of cloud + local books');
assert.deepEqual(merged.now, ['piranesi', 'solaris'], 'Expected finished books pruned from Currently Reading');
assert.deepEqual(merged.q, ['annihilation'], 'Expected already-read books pruned from merged queue');
assert.equal(merged.notes.hyperion, 'Time Tombs forever.');
assert.equal(merged.notes.blindsight, 'Hardest first-contact idea ever.');
assert.equal(merged.love['hyperion|deep_time'], 1);
assert.equal(merged.love['blindsight|first_contact'], 1);
assert.equal(merged.me?.name, 'Barry');

const samplePassport = buildPublicPassport({
  id: 'u_test1',
  handle: 'barry',
  name: 'Barry Napier',
  email: 'private@example.com',
  google_sub: 'secret_sub',
  picture: '',
  state: merged,
  created_at: new Date().toISOString(),
}, tagSet);
assert.equal(samplePassport.email, undefined, 'Passport JSON must never expose email');
assert.equal(samplePassport.google_sub, undefined, 'Passport JSON must never expose google_sub');
assert.equal(samplePassport.me?.photo, undefined, 'Passport JSON must strip raw base64 selfie');
assert.equal(samplePassport.booksCount, 4);
assert.equal(samplePassport.readingNow.length, 2, 'Expected Currently Reading books on Public Passport');
assert.equal(samplePassport.books[0].note, 'Time Tombs forever.', 'Expected reader note on Public Passport book');

const ppPng = await renderOgPng(new URLSearchParams('u=barry'), samplePassport);
assert.ok(ppPng.length > 20000 && ppPng[0] === 0x89 && ppPng[1] === 0x50, 'Invalid Passport OG PNG');
const ppMetaHtml = injectShareMeta(html, new URLSearchParams('u=barry'), 'https://yourstorydna.com', samplePassport);
assert.ok(ppMetaHtml.includes('Barry Napier (@barry) · Story DNA Passport'), 'Missing Passport OG title in /u/barry HTML');
assert.ok(ppMetaHtml.includes('https://yourstorydna.com/api/og?u=barry'), 'Missing Passport og:image URL');

// 1c. Unit-verify instant Title+Author catalog matcher, calibrated Story DNA Resonance %, and recommend_for_genome tool
const { findCatalogMatch, _runTool } = await import(path.join(root, 'api/chat.js'));
const shroudHit = findCatalogMatch('Shroud Adrian Tchaikovsky');
assert.ok(shroudHit && shroudHit.id === 'shroud', `Expected instant catalog hit for "Shroud Adrian Tchaikovsky", got ${shroudHit?.id}`);
const phmHit = findCatalogMatch('Project Hail Mary by Andy Weir');
assert.ok(phmHit && phmHit.id === 'project-hail-mary', `Expected instant catalog hit for "Project Hail Mary by Andy Weir", got ${phmHit?.id}`);
const simOut = _runTool('similar_books', { book: 'hyperion', limit: 4 }, new Set());
assert.ok(Array.isArray(simOut.results) && simOut.results.length === 4, 'Expected 4 similar books for hyperion');
assert.ok(parseInt(simOut.results[0].dna_resonance, 10) >= 65, `Expected calibrated dna_resonance >= 65% for top Hyperion kin, got ${simOut.results[0].dna_resonance}`);
const genRecOut = _runTool('recommend_for_genome', { limit: 4 }, new Set(), {
  readSet: new Set(['hyperion', 'blindsight']),
  queueSet: new Set(['shroud']),
  nowSet: new Set(['children-of-time']),
  nopeSet: new Set(['dune']),
});
assert.ok(Array.isArray(genRecOut.results) && genRecOut.results.length === 4, 'Expected 4 genome recommendations');
for (const r of genRecOut.results) {
  assert.ok(!['hyperion', 'blindsight', 'shroud', 'children-of-time', 'dune'].includes(r.id), `recommend_for_genome leaked excluded book ${r.id}`);
}

// 2. Spin up api/server.js on ephemeral port and verify security hardening
const TEST_PORT = 18941;
const proc = spawn(process.execPath, [path.join(root, 'api/server.js')], {
  env: { ...process.env, PORT: String(TEST_PORT), ANTHROPIC_API_KEY: '', DATABASE_URL: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let errBuf = '';
proc.stderr.on('data', chunk => { errBuf += String(chunk); });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('API startup timeout: ' + errBuf)), 5000);
  proc.stdout.on('data', chunk => {
    if (String(chunk).includes('api on')) { clearTimeout(timer); resolve(); }
  });
  proc.on('exit', code => { clearTimeout(timer); reject(new Error('API exited early (' + code + '): ' + errBuf)); });
});

try {
  // Check health + security headers
  const hRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/health`);
  assert.equal(hRes.status, 200);
  assert.equal(hRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(hRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(hRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const hJson = await hRes.json();
  assert.equal(hJson.ok, true);
  assert.ok(hJson.librarian && hJson.librarian.books >= 2500, `Expected Librarian index >= 2500 books, got ${hJson.librarian?.books}`);
  assert.ok(hJson.librarian && hJson.librarian.genes >= 520, `Expected Librarian index >= 520 genes, got ${hJson.librarian?.genes}`);

  // Check live multi-source cover resolver (/api/cover)
  const covRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/cover?t=All%20Systems%20Red&a=Martha%20Wells`, { redirect: 'manual' });
  assert.equal(covRes.status, 302, `Expected 302 from /api/cover, got ${covRes.status}`);
  assert.ok(/^https:\/\//.test(covRes.headers.get('location') || ''), 'Expected HTTPS cover redirect URL');

  // Check dynamic 1200x630 PNG OG preview card endpoint + dynamic share HTML meta injection
  const ogRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/og?splice=Barry~Void%20Seer~hyperion~deep_time,cyberpunk`);
  assert.equal(ogRes.status, 200);
  assert.equal(ogRes.headers.get('content-type'), 'image/png');
  assert.equal(ogRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
  const ogBuf = Buffer.from(await ogRes.arrayBuffer());
  assert.ok(ogBuf.length > 20000 && ogBuf[0] === 0x89 && ogBuf[1] === 0x50 && ogBuf[2] === 0x4e && ogBuf[3] === 0x47, 'Invalid PNG magic bytes from /api/og');

  const shRes = await fetch(`http://127.0.0.1:${TEST_PORT}/?splice=Barry~Void%20Seer~hyperion~deep_time,cyberpunk`);
  assert.equal(shRes.status, 200);
  const shHtml = await shRes.text();
  assert.ok(shHtml.includes('Splice your Story DNA with Barry (Void Seer)'), 'Missing dynamic OG title on /?splice=');
  assert.ok(shHtml.includes('https://yourstorydna.com/api/og?splice='), 'Missing dynamic og:image URL on /?splice=');

  // Check /u/:handle, /book/:id, /gene/:slug, /sitemap.xml, /api/book-notes/:id, /api/book-meta/:id
  const uRes = await fetch(`http://127.0.0.1:${TEST_PORT}/u/demo_reader`);
  assert.equal(uRes.status, 200, 'Expected /u/:handle to serve 200 app shell');
  const uOgRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/og?u=demo_reader`);
  assert.equal(uOgRes.status, 200);
  assert.equal(uOgRes.headers.get('content-type'), 'image/png');

  const bkPageRes = await fetch(`http://127.0.0.1:${TEST_PORT}/book/shroud`);
  assert.equal(bkPageRes.status, 200, 'Expected /book/shroud SSR route to return 200');
  const bkPageHtml = await bkPageRes.text();
  assert.ok(bkPageHtml.includes('"@type":"Book"') && bkPageHtml.includes('"name":"Shroud"'), 'Missing Schema.org Book JSON-LD on /book/shroud');
  assert.ok(bkPageHtml.includes('<link rel="canonical" href="https://yourstorydna.com/book/shroud">'), 'Missing canonical link on /book/shroud');

  const gnPageRes = await fetch(`http://127.0.0.1:${TEST_PORT}/gene/first_contact`);
  assert.equal(gnPageRes.status, 200, 'Expected /gene/first_contact SSR route to return 200');
  const gnPageHtml = await gnPageRes.text();
  assert.ok(gnPageHtml.includes('"@type":"CollectionPage"'), 'Missing Schema.org CollectionPage JSON-LD on /gene/first_contact');

  const smRes = await fetch(`http://127.0.0.1:${TEST_PORT}/sitemap.xml`);
  assert.equal(smRes.status, 200);
  const smXml = await smRes.text();
  assert.ok(smXml.includes('https://yourstorydna.com/book/shroud') && smXml.includes('https://yourstorydna.com/gene/first_contact'), 'Missing book/gene URLs in /sitemap.xml');

  const bnRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/book-notes/shroud`);
  assert.equal(bnRes.status, 200);
  const bnJson = await bnRes.json();
  assert.ok(Array.isArray(bnJson.notes), 'Expected notes array from /api/book-notes/shroud');

  const bmRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/book-meta/perdido-street-station`);
  assert.equal(bmRes.status, 200);
  const bmJson = await bmRes.json();
  assert.ok(bmJson.about && bmJson.about.length > 40, 'Expected synopsis from /api/book-meta/perdido-street-station');

  // Check CSRF rejection on /api/sample, /api/media-dna, /api/chat, /api/scan-shelf, and reader auth/sync/friend mutations
  for (const [ep, method] of [['/api/sample', 'POST'], ['/api/media-dna', 'POST'], ['/api/chat', 'POST'], ['/api/scan-shelf', 'POST'], ['/api/auth/google', 'POST'], ['/api/friends/add', 'POST'], ['/api/friends/send', 'POST'], ['/api/me/state', 'PUT']]) {
    const r = await fetch(`http://127.0.0.1:${TEST_PORT}${ep}`, {
      method,
      headers: { 'content-type': 'application/json', origin: 'https://evil.example.com' },
      body: JSON.stringify({ q: 'test' }),
    });
    assert.equal(r.status, 403, `Expected 403 on cross-origin ${method} ${ep}`);
  }

  // Check null JSON body handling (must return 400/503, never 500 TypeError)
  const nullRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://yourstorydna.com' },
    body: 'null',
  });
  assert.notEqual(nullRes.status, 500, 'Null JSON body caused 500 error');

  // Verify X-Forwarded-For leftmost spoofing cannot bypass per-IP rate limit on /api/admin/login
  let got429 = false;
  for (let i = 0; i < 18; i++) {
    const r = await fetch(`http://127.0.0.1:${TEST_PORT}/api/admin/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://yourstorydna.com',
        'x-forwarded-for': `203.0.113.${i}, 198.51.100.77`,
      },
      body: JSON.stringify({ credential: 'fake' }),
    });
    if (r.status === 429) { got429 = true; break; }
  }
  assert.ok(got429, 'Expected 429 rate limit even when client spoofs leftmost X-Forwarded-For');
} finally {
  proc.kill('SIGTERM');
}

console.log('SMOKE TEST PASSED');
