// Dynamic 1200x630 PNG Open Graph card generator + HTML meta rewriter for ?splice=, ?book=, and ?gene= links.
// Uses pure WebAssembly @resvg/resvg-wasm + bundled Unbounded & Manrope static TTF fonts (zero native C++ deps).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { LIB, GENE, findBook, gname } from './chat.js';

const require = createRequire(import.meta.url);
const WASM_PATH = require.resolve('@resvg/resvg-wasm/index_bg.wasm');
const FONT_UNBOUNDED = fs.readFileSync(new URL('./fonts/Unbounded-ExtraBold.ttf', import.meta.url));
const FONT_MANROPE = fs.readFileSync(new URL('./fonts/Manrope-Bold.ttf', import.meta.url));

let wasmReady = null;
function ensureWasm() {
  if (!wasmReady) wasmReady = initWasm(fs.readFileSync(WASM_PATH));
  return wasmReady;
}

const PNG_CACHE = new Map();
const MAX_CACHE = 200;

const TAG_NAMES = {
  ancient_alien: 'Ancient aliens', lost_tech: 'Lost tech', megastructure: 'Megastructures',
  deep_time: 'Deep time', cosmic_horror: 'Cosmic horror', weird_bio: 'Weird biology',
  body_mod: 'Body mods', mind_hack: 'Mind hacks', consciousness_transfer: 'Mind transfer',
  cyberpunk: 'Cyberpunk', noir_detective: 'Noir detective', military_sf: 'Military',
  combat_heavy: 'Badass combat', power_armor: 'Power armor', space_opera: 'Space opera',
  first_contact: 'First contact', alien_pov: 'Alien POV', urban_weird: 'Urban weird',
  mythic: 'Mythic', literary: 'Literary', humor: 'Humor', time_loop_or_travel: 'Time bends',
  revenge: 'Revenge', heist_or_caper: 'Heists', romance: 'Romance', dystopia_caste: 'Caste dystopia',
  crew_ensemble: 'Crew', epic_fantasy: 'Epic fantasy', grimdark: 'Grimdark', hard_magic: 'Hard magic',
  soft_magic: 'Soft magic', dark_magic: 'Dark magic', dragons: 'Dragons', court_intrigue: 'Court intrigue',
  hidden_world: 'Hidden worlds', dark_academia: 'Dark academia', science_fantasy: 'Science fantasy',
  cozy: 'Cozy', romantasy: 'Romantasy', mystery_puzzle: 'Puzzle mystery', psychological: 'Psychological',
  espionage: 'Espionage', crime_underworld: 'Crime & syndicate', gothic: 'Gothic & haunted',
  folk_horror: 'Folk & occult', survival: 'Survival', historical_epic: 'Historical epic',
  family_saga: 'Generational saga', philosophical: 'Big ideas', satire: 'Sharp satire',
};

const PALETTE = ['#5CE1FF', '#FF66C4', '#7CE6B8', '#FFC857', '#B79CFF', '#FF8A5C'];

const escXml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function wrapLines(text, maxChars, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    } else {
      cur = next;
    }
  }
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const rest = words.slice(usedWords).join(' ');
  if (rest) {
    lines.push(rest.length > maxChars ? rest.slice(0, Math.max(1, maxChars - 1)).trimEnd() + '...' : rest);
  } else if (cur && lines.length < maxLines) {
    lines.push(cur);
  }
  return lines.slice(0, maxLines);
}

function labelFor(slug) {
  return TAG_NAMES[slug] || GENE.get(slug)?.n || String(slug || '').replace(/_/g, ' ');
}

function parseCardModel(sp, passport = null) {
  if (passport && passport.handle) {
    const pillLabels = (passport.topGenes || ['literary', 'cyberpunk', 'deep_time']).slice(0, 5).map(labelFor);
    const favs = (passport.favTitles || []).slice(0, 3);
    return {
      kind: 'passport',
      kicker: `STORY DNA PASSPORT  ·  @${String(passport.handle).toUpperCase()}`,
      headline: `${passport.name} (${passport.title || 'Voyager'})`,
      sub: favs.length
        ? `Level ${passport.lv} ${passport.rar} Reader · ${passport.booksCount} books sequenced including ${favs.join(', ')}. Open to compare & splice your Story DNA.`
        : `Level ${passport.lv} ${passport.rar} Reader on The Library. Open to compare Story DNA genes and find Bridge Books to read together.`,
      pills: pillLabels,
      badgeTop: `${String(passport.rar || 'READER').toUpperCase()} CARD`,
      badgeBig: `LV ${passport.lv || 1}`,
      badgeSub: `${passport.booksCount || 0} ${passport.booksCount === 1 ? 'BOOK' : 'BOOKS'} IN DNA`,
      accentA: '#5CE1FF',
      accentB: '#B79CFF',
      ogTitle: `${passport.name} (@${passport.handle}) · Story DNA Passport`,
      ogDesc: `Level ${passport.lv} ${passport.title || 'Reader'} (${pillLabels.slice(0, 3).join(', ')}). Compare shelves and splice your Story DNA on The Library.`,
    };
  }

  const spliceRaw = sp.get('splice');
  const bookId = sp.get('book');
  const geneSlug = sp.get('gene');

  if (spliceRaw) {
    const parts = String(spliceRaw).split('~');
    const name = String(parts[0] || 'Reader').trim().slice(0, 22) || 'Reader';
    const cls = String(parts[1] || 'Voyager').trim().slice(0, 26) || 'Voyager';
    const bookIds = String(parts[2] || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4);
    const genes = String(parts[3] || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5);
    const favTitles = bookIds.map(id => findBook(id)?.t).filter(Boolean).slice(0, 3);
    const pillLabels = (genes.length ? genes : ['literary', 'cyberpunk', 'deep_time']).map(labelFor);
    return {
      kind: 'splice',
      kicker: 'TWO-READER STORY DNA SPLICE',
      headline: `${name} (${cls})`,
      sub: favTitles.length
        ? `Built from ${favTitles.join(', ')}. Open to cross-breed your Story DNA and unlock 3 Bridge Books neither of you has read.`
        : 'Open to cross-breed your Story DNA, measure Genetic Resonance, and unlock 3 Bridge Books neither of you has read.',
      pills: pillLabels,
      badgeTop: 'GENETIC',
      badgeBig: 'SPLICE',
      badgeSub: '3 UNREAD BRIDGE BOOKS',
      accentA: '#5CE1FF',
      accentB: '#FF66C4',
      ogTitle: `Splice your Story DNA with ${name} (${cls})`,
      ogDesc: `Compare Story DNA genes (${pillLabels.slice(0, 3).join(', ')}) and find 3 Bridge Books neither of you has read.`,
    };
  }

  if (bookId) {
    const b = findBook(bookId);
    if (b) {
      const pills = (b.g || []).slice(0, 5).map(gname);
      return {
        kind: 'book',
        kicker: `STORY DNA SEQUENCED${b.y ? '  ·  ' + b.y : ''}`,
        headline: b.t,
        author: b.a ? `by ${b.a}` : '',
        sub: b.d ? b.d.slice(0, 200) : `Explore every book that shares ${b.t}'s strongest Story DNA ingredients.`,
        pills,
        badgeTop: 'CARRIES',
        badgeBig: String((b.g || []).length || pills.length),
        badgeSub: 'STORY GENES',
        accentA: '#5CE1FF',
        accentB: '#7CE6B8',
        ogTitle: `${b.t}${b.a ? ' by ' + b.a : ''} · Story DNA`,
        ogDesc: `Story genes inside ${b.t}: ${pills.slice(0, 4).join(', ')}. Find every book built from the same DNA.`,
      };
    }
  }

  if (geneSlug) {
    const g = GENE.get(geneSlug);
    const name = labelFor(geneSlug);
    const carriers = LIB.books.filter(b => (b.g || []).includes(geneSlug)).length;
    return {
      kind: 'gene',
      kicker: 'STORY DNA FRAGMENT',
      headline: name,
      sub: g?.d ? `${g.d}. Carried by ${carriers || 'dozens of'} books in The Library.` : `Explore every book carrying the ${name} gene across genres.`,
      pills: LIB.books.filter(b => (b.g || []).includes(geneSlug)).slice(0, 4).map(b => b.t),
      badgeTop: 'CARRIERS',
      badgeBig: String(carriers || 24),
      badgeSub: 'SEQUENCED BOOKS',
      accentA: '#7CE6B8',
      accentB: '#5CE1FF',
      ogTitle: `${name} · Story DNA Fragment`,
      ogDesc: g?.d ? `${g.d}. Browse ${carriers} books carrying ${name} on The Library.` : `Browse books carrying ${name} on The Library.`,
    };
  }

  return {
    kind: 'home',
    kicker: 'EVERY STORY HAS DNA',
    headline: 'THE LIBRARY',
    sub: `${LIB.books.length.toLocaleString()} books sequenced across sci-fi, fantasy, thriller, horror, literary, and historical fiction.`,
    pills: ['Film or Game -> Books', 'Goodreads Import', 'Snap Bookshelf', 'Two-Reader DNA Splice'],
    badgeTop: 'CATALOG',
    badgeBig: `${Math.floor(LIB.books.length / 100) * 100}+`,
    badgeSub: `${LIB.genes.length} STORY GENES`,
    accentA: '#5CE1FF',
    accentB: '#FF66C4',
    ogTitle: 'The Library · Discover your Story DNA',
    ogDesc: `Name a book, film, or game you loved. Sequence your Story DNA across ${LIB.books.length.toLocaleString()} books and ${LIB.genes.length} story genes.`,
  };
}

function buildHelixSvg(cx, top, bot, R, colA, colB) {
  const rungs = [];
  let pathA = '', pathB = '';
  for (let y = top; y <= bot; y += 6) {
    const a = (y - top) * 0.026;
    const x1 = (cx + Math.cos(a) * R).toFixed(1);
    const x2 = (cx - Math.cos(a) * R).toFixed(1);
    pathA += (y === top ? `M ${x1} ${y}` : ` L ${x1} ${y}`);
    pathB += (y === top ? `M ${x2} ${y}` : ` L ${x2} ${y}`);
  }
  for (let y = top + 18; y <= bot - 18; y += 30) {
    const a = (y - top) * 0.026;
    const x1 = (cx + Math.cos(a) * R).toFixed(1);
    const x2 = (cx - Math.cos(a) * R).toFixed(1);
    rungs.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="url(#rungG)" stroke-width="2.5" stroke-opacity="0.55" stroke-linecap="round"/>`);
    rungs.push(`<circle cx="${x1}" cy="${y}" r="4.2" fill="${colA}"/><circle cx="${x2}" cy="${y}" r="4.2" fill="${colB}"/>`);
  }
  return `
    ${rungs.join('')}
    <path d="${pathA}" fill="none" stroke="${colA}" stroke-width="12" stroke-opacity="0.18" stroke-linecap="round"/>
    <path d="${pathB}" fill="none" stroke="${colB}" stroke-width="12" stroke-opacity="0.18" stroke-linecap="round"/>
    <path d="${pathA}" fill="none" stroke="${colA}" stroke-width="3.5" stroke-opacity="0.95" stroke-linecap="round"/>
    <path d="${pathB}" fill="none" stroke="${colB}" stroke-width="3.5" stroke-opacity="0.95" stroke-linecap="round"/>
  `;
}

function buildPillsSvg(pills, startX, startY, maxWidth) {
  let x = startX, y = startY;
  const nodes = [];
  pills.slice(0, 5).forEach((raw, idx) => {
    const label = String(raw).slice(0, 28);
    const w = Math.round(label.length * 9.0 + 38);
    if (x + w > startX + maxWidth && x > startX) {
      x = startX;
      y += 46;
    }
    if (y > startY + 52) return;
    const col = PALETTE[idx % PALETTE.length];
    nodes.push(`
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="36" rx="18" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="1.6" stroke-opacity="0.85"/>
        <circle cx="16" cy="18" r="4.5" fill="${col}"/>
        <text x="28" y="23" font-family="Manrope" font-weight="700" font-size="15.5" fill="#F4F7FF">${escXml(label)}</text>
      </g>
    `);
    x += w + 10;
  });
  return nodes.join('');
}

function buildSvg(m) {
  const headSize = m.headline.length > 28 ? 42 : m.headline.length > 18 ? 50 : 58;
  const maxHeadChars = headSize <= 42 ? 26 : headSize <= 50 ? 22 : 18;
  const headLines = wrapLines(m.headline, maxHeadChars, 2);
  const headLineH = Math.round(headSize * 1.14);
  let curY = 166;
  const headSvg = headLines.map((ln, idx) => {
    const y = curY + idx * headLineH;
    return `<text x="72" y="${y}" font-family="Unbounded" font-weight="800" font-size="${headSize}" fill="#FFFFFF">${escXml(ln)}</text>`;
  }).join('');
  curY += headLines.length * headLineH;

  let authorSvg = '';
  if (m.author) {
    curY += 8;
    authorSvg = `<text x="72" y="${curY}" font-family="Manrope" font-weight="700" font-size="24" fill="${m.accentA}">${escXml(m.author)}</text>`;
    curY += 36;
  } else {
    curY += 18;
  }

  const subLines = wrapLines(m.sub, 56, 3);
  const subSvg = subLines.map((ln, idx) => (
    `<text x="72" y="${curY + idx * 31}" font-family="Manrope" font-weight="700" font-size="21" fill="#B8C4E6">${escXml(ln)}</text>`
  )).join('');
  const pillsY = Math.min(458, curY + subLines.length * 31 + 22);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glowA" cx="18%" cy="18%" r="65%">
      <stop offset="0%" stop-color="${m.accentA}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#050816" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="86%" cy="78%" r="60%">
      <stop offset="0%" stop-color="${m.accentB}" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#050816" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rungG" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${m.accentA}"/>
      <stop offset="100%" stop-color="${m.accentB}"/>
    </linearGradient>
    <linearGradient id="cardG" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0B112B"/>
      <stop offset="100%" stop-color="#060919"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="#050816"/>
  <rect width="1200" height="630" fill="url(#glowA)"/>
  <rect width="1200" height="630" fill="url(#glowB)"/>
  <rect x="28" y="28" width="1144" height="574" rx="28" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5"/>

  ${buildHelixSvg(1018, 56, 574, 72, m.accentA, m.accentB)}

  <g transform="translate(888, 212)">
    <rect width="260" height="196" rx="24" fill="url(#cardG)" stroke="${m.accentA}" stroke-opacity="0.6" stroke-width="2"/>
    <text x="130" y="50" text-anchor="middle" font-family="Manrope" font-weight="700" font-size="14" letter-spacing="3" fill="${m.accentA}">${escXml(m.badgeTop)}</text>
    <text x="130" y="118" text-anchor="middle" font-family="Unbounded" font-weight="800" font-size="${m.badgeBig.length > 5 ? 36 : 52}" fill="#FFFFFF">${escXml(m.badgeBig)}</text>
    <text x="130" y="158" text-anchor="middle" font-family="Manrope" font-weight="700" font-size="13.5" letter-spacing="2" fill="#B8C4E6">${escXml(m.badgeSub)}</text>
  </g>

  <text x="72" y="96" font-family="Manrope" font-weight="700" font-size="16" letter-spacing="4" fill="${m.accentA}">${escXml(m.kicker)}</text>
  ${headSvg}
  ${authorSvg}
  ${subSvg}
  ${buildPillsSvg(m.pills, 72, pillsY, 770)}

  <text x="72" y="566" font-family="Unbounded" font-weight="800" font-size="20" letter-spacing="2" fill="#FFFFFF">THE LIBRARY</text>
  <text x="276" y="566" font-family="Manrope" font-weight="700" font-size="18" fill="${m.accentA}">yourstorydna.com</text>
</svg>`;
}

export async function renderOgPng(searchParams, passport = null) {
  const key = (passport && passport.handle ? `u:${passport.handle}:${passport.booksCount}:${passport.lv}` : searchParams.toString()).slice(0, 400);
  const hit = PNG_CACHE.get(key);
  if (hit) return hit;

  await ensureWasm();
  const model = parseCardModel(searchParams, passport);
  const svg = buildSvg(model);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: {
      fontBuffers: [FONT_UNBOUNDED, FONT_MANROPE],
      loadSystemFonts: false,
      defaultFontFamily: 'Manrope',
    },
  });
  const png = resvg.render().asPng();
  if (PNG_CACHE.size >= MAX_CACHE) {
    const oldest = PNG_CACHE.keys().next().value;
    if (oldest !== undefined) PNG_CACHE.delete(oldest);
  }
  PNG_CACHE.set(key, png);
  return png;
}

const GENRE_LABELS = {
  sf: 'Science Fiction',
  fantasy: 'Fantasy',
  thriller: 'Thriller & Mystery',
  horror: 'Horror & Weird Fiction',
  literary: 'Literary Fiction',
  historical: 'Historical Fiction',
};

export function buildShareMeta(searchParams, baseOrigin = 'https://yourstorydna.com', passport = null) {
  const m = parseCardModel(searchParams, passport);
  if (passport && passport.handle) {
    const h = encodeURIComponent(passport.handle);
    return {
      title: m.ogTitle,
      description: m.ogDesc,
      imageUrl: `${baseOrigin}/api/og?u=${h}`,
      pageUrl: `${baseOrigin}/u/${h}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        name: m.ogTitle,
        description: m.ogDesc,
        url: `${baseOrigin}/u/${h}`,
      },
    };
  }
  const bookId = searchParams.get('book');
  if (bookId) {
    const b = findBook(bookId);
    if (b) {
      const bid = encodeURIComponent(b.id);
      const pageUrl = `${baseOrigin}/book/${bid}`;
      const imageUrl = `${baseOrigin}/api/og?book=${bid}`;
      const ld = {
        '@context': 'https://schema.org',
        '@type': 'Book',
        name: b.t,
        ...(b.a ? { author: { '@type': 'Person', name: b.a } } : {}),
        ...(b.y ? { datePublished: String(b.y) } : {}),
        ...(b.pg ? { numberOfPages: +b.pg } : {}),
        genre: GENRE_LABELS[b.ge] || 'Fiction',
        description: m.ogDesc,
        url: pageUrl,
        image: imageUrl,
      };
      return { title: m.ogTitle, description: m.ogDesc, imageUrl, pageUrl, jsonLd: ld };
    }
  }
  const geneSlug = searchParams.get('gene');
  if (geneSlug && (TAG_NAMES[geneSlug] || GENE.has(geneSlug))) {
    const gs = encodeURIComponent(geneSlug);
    const pageUrl = `${baseOrigin}/gene/${gs}`;
    const imageUrl = `${baseOrigin}/api/og?gene=${gs}`;
    const carriers = LIB.books.filter(b => (b.g || []).includes(geneSlug)).slice(0, 10);
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: m.ogTitle,
      description: m.ogDesc,
      url: pageUrl,
      image: imageUrl,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: carriers.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.t,
          url: `${baseOrigin}/book/${encodeURIComponent(b.id)}`,
        })),
      },
    };
    return { title: m.ogTitle, description: m.ogDesc, imageUrl, pageUrl, jsonLd: ld };
  }
  const qs = searchParams.toString();
  const imgUrl = `${baseOrigin}/api/og${qs ? '?' + qs : ''}`;
  const pageUrl = `${baseOrigin}/${qs ? '?' + qs : ''}`;
  return { title: m.ogTitle, description: m.ogDesc, imageUrl: imgUrl, pageUrl, jsonLd: null };
}

export function injectShareMeta(html, searchParams, baseOrigin = 'https://yourstorydna.com', passport = null) {
  const { title, description, imageUrl, pageUrl, jsonLd } = buildShareMeta(searchParams, baseOrigin, passport);
  const t = escXml(title), d = escXml(description), im = escXml(imageUrl), u = escXml(pageUrl);
  const extraHead = `<link rel="canonical" href="${u}">` + (jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '');
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>${extraHead}`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${d}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${t}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${d}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${u}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${im}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${t}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${d}">`)
    .replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${im}">`);
}
