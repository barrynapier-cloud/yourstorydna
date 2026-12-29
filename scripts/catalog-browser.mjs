// Offline browser tests. Run with Playwright and Chromium available to Node.
// All HTTP requests resolve to files or fixtures, including the catalog and API.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { test, after } from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
after(() => browser.close());
const site = new URL('../site/', import.meta.url);
const catalog = readFileSync(new URL('data/catalog_extra.json', site));
const readerDnaBody = readFileSync(new URL('data/reader_dna.json', site));
const [first, second] = JSON.parse(catalog);
const siteFiles = new Set(['/index.html', '/observatory.js', '/claude-shim.js', '/librarian.js']);
const saved = { books: [first.id], q: [second.id], off: [first.id], step: 'play' };

async function fixture(t, { search = '', initial, broken = false, withReaderDna = false, found = [] } = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const pending = Promise.withResolvers();
  const fetched = Promise.withResolvers();
  t.after(async () => { pending.resolve(); await page.close(); assert.deepEqual(errors, []); });
  page.setDefaultTimeout(4000);
  await page.addInitScript(s => {
    localStorage.setItem('lib.intro.v2', '1');
    if (s) localStorage.setItem('lib.ui.lineage', JSON.stringify(s));
  }, initial);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://reader.test') return route.abort();
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (siteFiles.has(path)) return route.fulfill({ path: fileURLToPath(new URL(path.slice(1), site)) });
    if (path === '/data/catalog_extra.json') {
      await pending.promise;
      if (broken) await route.abort();
      else await route.fulfill({ contentType: 'application/json', body: catalog });
      fetched.resolve();
      return;
    }
    if (path === '/data/reader_dna.json' && withReaderDna) {
      return route.fulfill({ contentType: 'application/json', body: readerDnaBody });
    }
    if (path === '/api/passport/testreader') return route.fulfill({ json: { passport: {
      handle: 'testreader', name: 'Test Reader', books: [first], topGenes: ['cyberpunk'], booksCount: 1,
    } } });
    if (path === '/api/books/found') return route.fulfill({ json: { books: found } });
    if (path.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.abort();
  });
  await page.goto('https://reader.test/' + search, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.SDNA && document.querySelector('.l2-quick'));
  const load = async () => {
    pending.resolve();
    await fetched.promise;
    if (!broken) await page.waitForFunction(id => !!window.SDNA.byId[id], first.id);
    else await page.evaluate(() => new Promise(done => setTimeout(done, 50)));
  };
  return { page, load };
}

test('shared link opens its book after delayed catalog resolution', async t => {
  const { page, load } = await fixture(t, { search: '?book=' + first.id });
  await load();
  await page.getByRole('dialog', { name: first.t }).waitFor();
  assert.equal(await page.evaluate(() => window.SDNA.B.length), 2748);
});

test('seed title opens without waiting on the network', async t => {
  const { page } = await fixture(t, { search: '?book=perdido-street-station' });
  await page.getByRole('dialog', { name: 'Perdido Street Station' }).waitFor();
});

test('network outage does not erase saved titles, queue, or exclusions', async t => {
  const { page, load } = await fixture(t, { initial: saved, broken: true });
  await load();
  const result = await page.evaluate(() => {
    window.SDNA.S.save();
    return [JSON.parse(localStorage.getItem('lib.ui.lineage')), window.SDNA.exportState()];
  });
  for (const state of result) for (const key of ['books', 'q', 'off']) assert.deepEqual(state[key], saved[key]);
});

test('catalog arrival restores delayed IDs but does not undo deliberate removals', async t => {
  const initial = { ...saved, q: [...saved.q, 'perdido-street-station'] };
  const { page, load } = await fixture(t, { initial });
  await page.evaluate(() => { window.SDNA.S.q = []; window.SDNA.S.save(); });
  await load();
  const state = await page.evaluate(() => window.SDNA.exportState());
  for (const key of ['books', 'q', 'off']) assert.deepEqual(state[key], saved[key]);
});

test('reader-added title restores even when absent from the base catalog', async t => {
  const custom = { ...first, id: 'u-extra-title', t: 'A unique title', tags: ['cyberpunk', 'literary'] };
  const { page, load } = await fixture(t, { initial: { books: [custom.id] }, found: [custom] });
  await page.waitForFunction(id => !!window.SDNA.byId[id], custom.id);
  await load();
  assert.deepEqual(await page.evaluate(() => window.SDNA.S.books), [custom.id]);
});

test('explicit reset cancels all waiting titles', async t => {
  const { page, load } = await fixture(t, { initial: saved });
  await page.evaluate(() => {
    const reset = document.createElement('button');
    reset.dataset.act = 'reset';
    document.body.appendChild(reset);
    reset.click();
  });
  await load();
  const state = await page.evaluate(() => window.SDNA.exportState());
  for (const key of ['books', 'q', 'off']) assert.deepEqual(state[key], []);
});

test('passport shelf attaches covers and actions when the catalog arrives late', async t => {
  const { page, load } = await fixture(t, { search: '?u=testreader' });
  await page.locator('.pp-bk').waitFor();
  await load();
  await page.locator('.pp-bk').click();
  await page.getByRole('dialog', { name: first.t }).waitFor();
});

test('only choosing Add Friend carries a profile into sign-in', async t => {
  const { page, load } = await fixture(t, { search: '?u=testreader' });
  await load();
  await page.locator('#ppFriendBtn').waitFor();
  await page.locator('.obv-x').click();
  await page.evaluate(() => window.Observatory.openAuthModal('signin'));
  assert.doesNotMatch(await page.locator('.obv-bridge').innerText(), /@testreader/);
  await page.evaluate(() => window.Observatory.openPassportModal('testreader'));
  await page.locator('#ppFriendBtn').click();
  assert.match(await page.locator('.obv-bridge').innerText(), /@testreader/);
  await page.locator('.obv-x').click();
  await page.evaluate(() => window.Observatory.openAuthModal('signin'));
  assert.doesNotMatch(await page.locator('.obv-bridge').innerText(), /@testreader/);
});

test('a cloud restore replaces local pending titles while the catalog loads', async t => {
  const { page, load } = await fixture(t, { initial: saved });
  const cloud = { books: [second.id], q: [first.id], off: [second.id] };
  await page.evaluate(state => window.SDNA.applyCloudSession({ user: { handle: 'fixture' }, state }), cloud);
  await load();
  const state = await page.evaluate(() => window.SDNA.exportState());
  for (const key of ['books', 'q', 'off']) assert.deepEqual(state[key], cloud[key]);
});

test('reader DNA sidecar lights up consensus, gene receipts, co-loves, and 11 feel dials', async t => {
  const { page, load } = await fixture(t, { search: '?book=blindsight', withReaderDna: true });
  await load();
  const dlg = page.getByRole('dialog', { name: 'Blindsight' });
  await dlg.waitFor();
  await dlg.locator('.d-pulse').waitFor();
  assert.match(await dlg.locator('.d-pulse').innerText(), /Source-verified DNA/);
  assert.ok(await dlg.locator('.lb-feel > div, .d-feel .feel').count() >= 10, 'Expected 11 evidenced feel dials on sequenced book');
  assert.ok(await dlg.locator('.d-cl-c').count() >= 1, 'Expected evidenced reader co-love cards');
  const firstGeneBtn = dlg.locator('.vgn').first();
  await firstGeneBtn.click();
  await dlg.locator('.d-grec:not([hidden])').waitFor();
  assert.match(await dlg.locator('.d-grec').innerText(), /Source:/);
});
