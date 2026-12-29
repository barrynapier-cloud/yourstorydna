"""Story DNA book ingest. Runs on the VPS in a one-shot container next to Postgres.

Steps (each can be switched with STEPS env, default all):
  genes   - sync genes table from genes_sf.json (append only)
  core    - curated core list (core.txt): Open Library match, upsert, genes as source claude-v1
  catalog - long tail from Open Library search by sci-fi subjects, genes from subject_map at low confidence
  kimi    - Kimi swarm sci-fi stubs (kimi_sf.json)
  kimiv2  - Kimi v2 receipt-backed gene review (ingest/kimi_v2/*.json)
  neonv3  - Neon v3 receipt-backed Story DNA, vibes, scales, verdicts, and co-loves (ingest/neon_v3/*.json)
  desc    - fetch work descriptions for books missing one (core first, then most read)
  prune   - flag catalog rows that are not really sci-fi (fantasy, horror, non-fiction, non-English) and duplicate core rows
  export  - write /out/data/books_sf.json (shown genes) and /out/data/catalog_sf.json (lite)
No secrets in this file: the DB password comes from the environment.
"""
import os, re, json, time, sys, urllib.request, urllib.parse, unicodedata
import psycopg

HERE = os.path.dirname(os.path.abspath(__file__))
UA = "StoryDNA-ingest/1.0 (book discovery app; contact via yourstorydna.com)"
STEPS = os.environ.get("STEPS", "genes,core,catalog,desc,export").split(",")
CAT_LIMIT = int(os.environ.get("CAT_LIMIT", "200"))     # per subject query
DESC_LIMIT = int(os.environ.get("DESC_LIMIT", "1500"))
OUT = os.environ.get("OUT", "/out")
PAUSE = float(os.environ.get("PAUSE", "0.35"))

def log(*a):
    print(*a, flush=True)

def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            if i == tries - 1:
                log("  fetch failed", url[:120], e); return None
            time.sleep(2 * (i + 1))
        finally:
            time.sleep(PAUSE)

def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = s.replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

def norm(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower())

def conn():
    pw = os.environ.get("POSTGRES_PASSWORD") or os.environ.get("PGPASSWORD")
    if not pw:
        log("no database password in environment"); sys.exit(2)
    return psycopg.connect(host=os.environ.get("PGHOST", "db"), dbname="library", user="library", password=pw, autocommit=True)

SCHEMA = """
ALTER TABLE books ADD COLUMN IF NOT EXISTS ol_key text;
ALTER TABLE books ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE books ADD COLUMN IF NOT EXISTS subjects text[];
ALTER TABLE books ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'core';
ALTER TABLE books ADD COLUMN IF NOT EXISTS readers int;
ALTER TABLE books ADD COLUMN IF NOT EXISTS ol_rating real;
ALTER TABLE books ADD COLUMN IF NOT EXISTS ol_rating_count int;
ALTER TABLE books ADD COLUMN IF NOT EXISTS editions int;
ALTER TABLE books ADD COLUMN IF NOT EXISTS updated_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS books_ol_key ON books(ol_key) WHERE ol_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS books_tier ON books(tier);
ALTER TABLE books ADD COLUMN IF NOT EXISTS excluded_reason text;
ALTER TABLE books ADD COLUMN IF NOT EXISTS free_url text;
ALTER TABLE books ADD COLUMN IF NOT EXISTS flags text[];
"""

# ---------- genes ----------
def step_genes(db):
    genes = json.load(open(os.path.join(HERE, "genes_sf.json")))
    fam_sort = {}; grp_sort = {}
    for i, g in enumerate(genes):
        fam_sort.setdefault(g["family"], len(fam_sort) + 1)
        grp_sort.setdefault((g["family"], g["group"]), len(grp_sort) + 1)
    kind = {"Feelings and effects": "feeling", "Format and facts": "fact"}
    with db.cursor() as c:
        for f, s in fam_sort.items():
            c.execute("INSERT INTO gene_families(name,sort) VALUES (%s,%s) ON CONFLICT (name) DO NOTHING", (f, s))
        for (f, gname), s in grp_sort.items():
            c.execute("""INSERT INTO gene_groups(family_id,name,sort) SELECT id,%s,%s FROM gene_families WHERE name=%s
                         ON CONFLICT (family_id,name) DO NOTHING""", (gname, s, f))
        added = 0
        for g in genes:
            c.execute("""INSERT INTO genes(slug,name,description,group_id,genre,kind)
                SELECT %s,%s,%s,gg.id,'sf',%s FROM gene_groups gg JOIN gene_families f ON f.id=gg.family_id
                WHERE f.name=%s AND gg.name=%s ON CONFLICT (slug) DO NOTHING""",
                (g["slug"], g["name"], g["desc"], kind.get(g["family"], "tag"), g["family"], g["group"]))
            added += c.rowcount
        c.execute("SELECT count(*) FROM genes WHERE genre='sf'")
        log(f"genes: added {added}, total sf genes {c.fetchone()[0]}")

# ---------- Open Library ----------
FIELDS = "key,title,author_name,first_publish_year,cover_i,subject,edition_count,ratings_average,ratings_count,readinglog_count,language"

def ol_match(title, author):
    q = {"title": title, "author": author, "fields": FIELDS, "limit": 5}
    d = get("https://openlibrary.org/search.json?" + urllib.parse.urlencode(q))
    docs = (d or {}).get("docs", [])
    if not docs:
        d = get("https://openlibrary.org/search.json?" + urllib.parse.urlencode({"q": f"{title} {author.split(' and ')[0]}", "fields": FIELDS, "limit": 5}))
        docs = (d or {}).get("docs", [])
    if not docs:
        return None
    nt = norm(title)
    best = sorted(docs, key=lambda x: (norm(x.get("title")) != nt, -(x.get("readinglog_count") or 0), -(x.get("edition_count") or 0)))[0]
    bt = norm(best.get("title"))
    if bt != nt and not (nt and (nt in bt or bt in nt)):
        return None
    return best

def upsert_book(c, *, slug, title, author, year, series, series_no, tier, doc, source):
    ol_key = doc.get("key") if doc else None
    if ol_key:
        c.execute("SELECT id, slug FROM books WHERE ol_key=%s", (ol_key,))
        r = c.fetchone()
        if r and r[1] != slug and tier == "catalog":
            return r[0], False
    c.execute("SELECT id FROM books WHERE slug=%s", (slug,))
    r = c.fetchone()
    vals = dict(title=title, author=author, year=year or (doc or {}).get("first_publish_year"),
                series=series, series_no=series_no, cover_id=str(doc["cover_i"]) if doc and doc.get("cover_i") else None,
                ol_key=ol_key, subjects=(doc or {}).get("subject", [])[:60] or None,
                readers=(doc or {}).get("readinglog_count"), ol_rating=(doc or {}).get("ratings_average"),
                ol_rating_count=(doc or {}).get("ratings_count"), editions=(doc or {}).get("edition_count"))
    if r:
        sets = ", ".join(f"{k}=COALESCE(%({k})s,{k})" for k in vals)
        c.execute(f"UPDATE books SET {sets}, tier=CASE WHEN tier='core' THEN 'core' ELSE %(tier)s END, updated_at=now() WHERE id=%(id)s",
                  {**vals, "tier": tier, "id": r[0]})
        return r[0], False
    c.execute("""INSERT INTO books(slug,title,author,series,series_no,genre,year,cover_id,source,ol_key,subjects,tier,readers,ol_rating,ol_rating_count,editions,updated_at)
                 VALUES (%(slug)s,%(title)s,%(author)s,%(series)s,%(series_no)s,'sf',%(year)s,%(cover_id)s,%(source)s,%(ol_key)s,%(subjects)s,%(tier)s,%(readers)s,%(ol_rating)s,%(ol_rating_count)s,%(editions)s,now())
                 RETURNING id""", {**vals, "slug": slug, "tier": tier, "source": source})
    return c.fetchone()[0], True

def set_genes(c, book_id, slugs, source, confidence, state, gene_ids):
    c.execute("DELETE FROM book_genes WHERE book_id=%s AND source=%s", (book_id, source))
    n = 0
    for s in dict.fromkeys(slugs):
        gid = gene_ids.get(s)
        if gid:
            c.execute("INSERT INTO book_genes(book_id,gene_id,source,confidence,state) VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                      (book_id, gid, source, confidence, state)); n += 1
    return n

def gene_id_map(c):
    c.execute("SELECT slug,id FROM genes"); return dict(c.fetchall())

# ---------- core ----------
def read_core():
    rows = []
    for line in open(os.path.join(HERE, "core.txt"), encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#"): continue
        p = [x.strip() for x in line.split("|")]
        if len(p) != 5: continue
        title, author, year, series, tags = p
        sname, sno = None, None
        if series:
            m = re.match(r"(.*?)\s*#\s*([\d.]+)$", series)
            sname, sno = (m.group(1), float(m.group(2))) if m else (series, None)
        rows.append(dict(title=title, author=author, year=int(year) if year.isdigit() and int(year) > 0 else None,
                         series=sname, series_no=sno, tags=tags.split()))
    return rows

def step_core(db):
    rows = read_core()
    with db.cursor() as c:
        gids = gene_id_map(c)
        matched = links = new = 0; misses = []; touched = []
        for i, r in enumerate(rows):
          try:
            doc = ol_match(r["title"], r["author"])
            if doc: matched += 1
            else: misses.append(r["title"])
            slug = slugify(r["title"])
            c.execute("SELECT author FROM books WHERE slug=%s", (slug,))
            ex = c.fetchone()
            if ex and norm(ex[0]) != norm(r["author"]):
                slug = slugify(r["title"] + " " + r["author"].split(" and ")[0].split()[-1])
            c.execute("SELECT slug, tier FROM books WHERE ol_key=%s AND slug<>%s", ((doc or {}).get("key"), slug))
            hit = c.fetchone() if doc else None
            if hit and hit[1] == "catalog":
                c.execute("SELECT 1 FROM books WHERE slug=%s", (slug,))
                if c.fetchone():
                    doc = {k: v for k, v in doc.items() if k != "key"}
                else:
                    slug = hit[0]
            elif hit:
                c.execute("SELECT 1 FROM books WHERE slug=%s", (slug,))
                if c.fetchone():
                    doc = {k: v for k, v in doc.items() if k != "key"}
                else:
                    slug = hit[0]
            bid, created = upsert_book(c, slug=slug, title=r["title"], author=r["author"], year=r["year"], series=r["series"],
                                       series_no=r["series_no"], tier="core", doc=doc, source="claude-v1")
            new += created; touched.append(bid)
            links += set_genes(c, bid, r["tags"], "claude-v1", 0.7, "shown", gids)
            if i % 50 == 0: log(f"core {i}/{len(rows)}")
          except Exception as e:
            log("  core error", r["title"], repr(e)[:200])
        log(f"core: {len(rows)} books, {new} new, {matched} matched on Open Library, {links} gene links")
        if misses: log("core no OL match:", "; ".join(misses[:40]))
        c.execute("UPDATE books SET excluded_reason=NULL WHERE id = ANY(%s)", (touched,))
        c.execute("UPDATE books SET excluded_reason='core-duplicate' WHERE tier='core' AND NOT (id = ANY(%s)) RETURNING title", (touched,))
        d = [r[0] for r in c.fetchall()]
        if d: log(f"core: flagged {len(d)} stale duplicate core rows:", "; ".join(d[:30]))

# ---------- catalog ----------
QUERIES = ['subject:"science fiction"', 'subject:"space opera"', 'subject:"cyberpunk"', 'subject:"dystopias"',
    'subject:"time travel"', 'subject:"robots"', 'subject:"artificial intelligence"', 'subject:"extraterrestrial beings"',
    'subject:"human-alien encounters"', 'subject:"life on other planets"', 'subject:"interplanetary voyages"',
    'subject:"space warfare"', 'subject:"imaginary wars and battles"', 'subject:"space colonies"', 'subject:"genetic engineering"',
    'subject:"virtual reality"', 'subject:"androids"', 'subject:"post-apocalyptic"', 'subject:"alternative histories"',
    'subject:"science fiction, humorous"', 'subject:"military science fiction"', 'subject:"science fiction romance"',
    'subject:"alien romance"', 'subject:"litrpg"', 'subject:"harem"', 'subject:"reverse harem"', 'subject:"cyborgs"',
    'subject:"telepathy"', 'subject:"nanotechnology"', 'subject:"hugo award"', 'subject:"nebula award"', 'subject:"first contact"',
    'subject:"galactic empires"', 'subject:"space ships"', 'subject:"mars (planet)"', 'subject:"clones"']
SF_HINT = ("science fiction", "space opera", "cyberpunk", "dystopia", "time travel", "robot", "artificial intelligence",
    "extraterrestrial", "alien", "interplanetary", "interstellar", "space warfare", "space colon", "android", "cyborg",
    "post-apocalyptic", "litrpg", "virtual reality", "genetic engineering", "galactic")
BAD = ("history and criticism", "criticism, interpretation", "bibliography", "encyclopedias", "dictionaries", "comic books",
    "graphic novels", "juvenile literature", "study guides", "film adaptations", "motion picture", "periodicals", "handbooks",
    "drawing", "coloring books", "picture books", "board books")

def subject_genes(subjects, smap):
    out = []
    low = [s.lower() for s in subjects or []]
    for key, genes in smap.items():
        if key.startswith("_"): continue
        if any(key in s for s in low): out += genes
    return out

def step_catalog(db):
    smap = json.load(open(os.path.join(HERE, "subject_map.json")))
    seen = set(); kept = new = links = 0; skipped = 0
    with db.cursor() as c:
        gids = gene_id_map(c)
        for q in QUERIES:
            pages = max(1, CAT_LIMIT // 100) * (5 if q == QUERIES[0] else 1)
            got = 0
            for page in range(1, pages + 1):
                d = get("https://openlibrary.org/search.json?" + urllib.parse.urlencode(
                    {"q": q + " language:eng", "sort": "readinglog", "fields": FIELDS, "limit": 100, "page": page}))
                docs = (d or {}).get("docs", [])
                if not docs: break
                for doc in docs:
                  try:
                    k = doc.get("key")
                    if not k or k in seen: continue
                    seen.add(k)
                    subj = [s.lower() for s in doc.get("subject", [])]
                    if any(b in s for s in subj for b in BAD) or not any(h in s for s in subj for h in SF_HINT):
                        skipped += 1; continue
                    if (doc.get("edition_count") or 0) < 2 and (doc.get("readinglog_count") or 0) < 5:
                        skipped += 1; continue
                    if not doc.get("author_name"): skipped += 1; continue
                    author = doc["author_name"][0]; title = doc.get("title", "").strip()
                    slug = slugify(title)
                    c.execute("SELECT id,author,ol_key FROM books WHERE slug=%s", (slug,))
                    ex = c.fetchone()
                    if ex and ex[2] != k and norm(ex[1]) != norm(author):
                        slug = slugify(title + " " + author.split()[-1])
                    bid, created = upsert_book(c, slug=slug, title=title, author=author, year=doc.get("first_publish_year"),
                                               series=None, series_no=None, tier="catalog", doc=doc, source="openlibrary")
                    new += created; kept += 1; got += 1
                    links += set_genes(c, bid, subject_genes(doc.get("subject"), smap), "ol-subjects", 0.4, "hidden", gids)
                  except Exception as e:
                    log("  catalog error", doc.get("title"), repr(e)[:200])
            log(f"catalog {q}: {got} kept (running total {kept}, new {new})")
    log(f"catalog: {kept} kept, {new} new books, {skipped} skipped, {links} subject gene links (hidden)")

# ---------- olgrow (Open Library, print-published books only) ----------
# Barry, Nov 26: grow the catalog with real published books, not Kindle-only or self-published.
# Keeps a work only if it has a publisher other than self-publishing platforms, an ISBN-backed edition count of 2+
# or real reader activity, plus the usual sci-fi subject checks. New rows are tier catalog, source openlibrary-print.
GROW_SUBJECTS = ["science fiction", "space opera", "cyberpunk", "dystopias", "time travel", "artificial intelligence",
                 "robots", "life on other planets", "extraterrestrial beings", "interplanetary voyages", "military science fiction",
                 "hard science fiction", "post-apocalyptic", "steampunk", "science fiction romance", "climate fiction",
                 "first contact", "space colonies", "genetic engineering", "virtual reality"]
SELF_PUB = ("independently published", "createspace", "kindle direct", "amazon digital", "lulu", "smashwords",
            "draft2digital", "authorhouse", "xlibris", "iuniverse", "trafford", "outskirts press", "self-published", "self published")
def step_olgrow(db):
    smap = json.load(open(os.path.join(HERE, "subject_map.json")))
    pages = int(os.environ.get("GROW_PAGES", "3"))
    seen = set(); n = {"kept": 0, "new": 0, "selfpub": 0, "thin": 0, "offgenre": 0, "nopub": 0}
    f = FIELDS + ",publisher,isbn"
    with db.cursor() as c:
        gids = gene_id_map(c)
        for subj in GROW_SUBJECTS:
            for era in ("", " first_publish_year:[2010 TO 2026]"):
                got = 0
                for page in range(1, pages + 1):
                    d = get("https://openlibrary.org/search.json?" + urllib.parse.urlencode(
                        {"q": f'subject:"{subj}" language:eng' + era, "sort": "readinglog", "fields": f, "limit": 100, "page": page}))
                    docs = (d or {}).get("docs", [])
                    if not docs: break
                    for doc in docs:
                      try:
                        k = doc.get("key")
                        if not k or k in seen: continue
                        seen.add(k)
                        sl = [x.lower() for x in doc.get("subject", [])]
                        if any(b in x for x in sl for b in BAD) or not any(h in x for x in sl for h in SF_HINT):
                            n["offgenre"] += 1; continue
                        pubs = [p.lower() for p in doc.get("publisher", [])]
                        real = [p for p in pubs if not any(sp in p for sp in SELF_PUB)]
                        if not pubs: n["nopub"] += 1; continue
                        if not real: n["selfpub"] += 1; continue
                        if not doc.get("isbn") or ((doc.get("edition_count") or 0) < 2 and (doc.get("readinglog_count") or 0) < 10):
                            n["thin"] += 1; continue
                        if not doc.get("author_name"): continue
                        author = doc["author_name"][0]; title = (doc.get("title") or "").strip()
                        slug = slugify(title)
                        c.execute("SELECT id,author,ol_key FROM books WHERE slug=%s", (slug,))
                        ex = c.fetchone()
                        if ex and ex[2] != k and norm(ex[1]) != norm(author):
                            slug = slugify(title + " " + author.split()[-1])
                            c.execute("SELECT 1 FROM books WHERE slug=%s", (slug,))
                            if c.fetchone(): slug = slugify(title + " " + author.split()[-1] + " " + k.split("/")[-1])
                        doc.pop("isbn", None)
                        bid, created = upsert_book(c, slug=slug, title=title, author=author, year=doc.get("first_publish_year"),
                                                   series=None, series_no=None, tier="catalog", doc=doc, source="openlibrary-print")
                        n["kept"] += 1; n["new"] += created; got += 1
                        if created: set_genes(c, bid, subject_genes(doc.get("subject"), smap), "ol-subjects", 0.4, "hidden", gids)
                      except Exception as e:
                        log("  olgrow error", doc.get("title"), repr(e)[:200])
                log(f"olgrow {subj}{' (2010+)' if era else ''}: {got} kept, running {n}")
    log(f"olgrow: {n}")

# ---------- kimi (swarm stubs as Open Library candidates) ----------
# kimi_sf.json: Kimi swarm sci-fi works {ol_key,title,author,year,cover_id,tags}. Each ol_key not yet in books
# is looked up on Open Library and added as a catalog row (prune then judges it like any other).
# Kimi tags have basis notes but no source URLs, so they load hidden at confidence 0.3, source 'kimi'.
def step_kimi(db):
    rows = json.load(open(os.path.join(HERE, "kimi_sf.json")))
    smap = json.load(open(os.path.join(HERE, "subject_map.json")))
    have = new = miss = tagged = 0
    with db.cursor() as c:
        gids = gene_id_map(c)
        for i, r in enumerate(rows):
          try:
            c.execute("SELECT id FROM books WHERE ol_key=%s", (r["ol_key"],))
            hit = c.fetchone()
            if hit:
                bid = hit[0]; have += 1
            else:
                d = get("https://openlibrary.org/search.json?" + urllib.parse.urlencode({"q": "key:" + r["ol_key"], "fields": FIELDS, "limit": 1}))
                docs = (d or {}).get("docs", [])
                if not docs or not docs[0].get("author_name"): miss += 1; continue
                doc = docs[0]
                title = (doc.get("title") or r["title"]).strip(); author = doc["author_name"][0]
                slug = slugify(title)
                c.execute("SELECT id,author,ol_key FROM books WHERE slug=%s", (slug,))
                ex = c.fetchone()
                if ex and ex[2] != doc.get("key") and norm(ex[1]) != norm(author):
                    slug = slugify(title + " " + author.split()[-1])
                    c.execute("SELECT 1 FROM books WHERE slug=%s", (slug,))
                    if c.fetchone(): slug = slugify(title + " " + author.split()[-1] + " " + r["ol_key"].split("/")[-1])
                bid, created = upsert_book(c, slug=slug, title=title, author=author, year=doc.get("first_publish_year"),
                                           series=None, series_no=None, tier="catalog", doc=doc, source="kimi")
                new += created
                set_genes(c, bid, subject_genes(doc.get("subject"), smap), "ol-subjects", 0.4, "hidden", gids)
            if r.get("tags"):
                tagged += set_genes(c, bid, r["tags"], "kimi", 0.3, "hidden", gids)
            if i % 200 == 0: log(f"kimi {i}/{len(rows)} (already had {have}, new {new})")
          except Exception as e:
            log("  kimi error", r.get("title"), repr(e)[:200])
    log(f"kimi: {len(rows)} stubs, {have} already in the DB, {new} new catalog books, {miss} not found on Open Library, {tagged} kimi gene links (hidden)")

# ---------- kimi v2 (receipt-backed gene review) ----------
# KIMI_V2="kimi_sf_20261126_01,..." loads ingest/kimi_v2/<batch>.json. confirm/add -> source kimi-v2, shown,
# confidence 0.9, evidence = url+verbatim quote. reject -> kimi-v2 row state rejected, and the claude-v1 row is
# hidden, except fact genes Kimi was too strict on (kept as they are).
KEEP_ON_REJECT = {"classic", "standalone", "series_start", "award_winner"}
def step_kimiv2(db):
    batches = [b for b in os.environ.get("KIMI_V2", "").split(",") if b]
    with db.cursor() as c:
        gids = gene_id_map(c)
        def book(slug, olk):
            c.execute("SELECT id FROM books WHERE slug=%s", (slug,)); r = c.fetchone()
            if not r and olk:
                c.execute("SELECT id FROM books WHERE ol_key=%s", (olk,)); r = c.fetchone()
            return r[0] if r else None
        for bname in batches:
            d = json.load(open(os.path.join(HERE, "kimi_v2", bname + ".json")))
            n = {"confirm": 0, "add": 0, "reject": 0, "hidden_v1": 0, "kept_fact": 0, "nobook": 0, "scales": 0, "docs": 0, "links": 0, "flags": 0}
            for r in d["genes"]:
                bid = book(r["b"], r.get("k")); gid = gids.get(r["g"])
                if not bid or not gid: n["nobook"] += 1; continue
                ev = json.dumps(r.get("e") or [], ensure_ascii=False)
                v = r["v"]
                state = "rejected" if v == "reject" else "shown"
                conf = 0.9 if v != "reject" else 0.0
                c.execute("""INSERT INTO book_genes(book_id,gene_id,source,presence,confidence,state,evidence) VALUES (%s,%s,'kimi-v2',%s,%s,%s,%s)
                             ON CONFLICT (book_id,gene_id,source) DO UPDATE SET presence=EXCLUDED.presence, confidence=EXCLUDED.confidence,
                             state=EXCLUDED.state, evidence=EXCLUDED.evidence""", (bid, gid, r.get("p") or 1, conf, state, ev))
                n[v] = n.get(v, 0) + 1
                if v == "reject":
                    if r["g"] in KEEP_ON_REJECT: n["kept_fact"] += 1
                    else:
                        c.execute("UPDATE book_genes SET state='hidden' WHERE book_id=%s AND gene_id=%s AND source='claude-v1' AND state='shown'", (bid, gid))
                        n["hidden_v1"] += c.rowcount
            for r in d["scales"]:
                bid = book(r["b"], r.get("k"))
                if not bid: continue
                c.execute("""INSERT INTO book_scales(book_id,scale,value,source) VALUES (%s,%s,%s,'kimi-v2')
                             ON CONFLICT (book_id,scale,source) DO UPDATE SET value=EXCLUDED.value""", (bid, r["s"], r["x"])); n["scales"] += 1
            for r in d["docs"]:
                for b in r["b"] or [None]:
                    bid = book(b, None) if b else None
                    c.execute("SELECT 1 FROM source_docs WHERE url IS NOT DISTINCT FROM %s AND book_id IS NOT DISTINCT FROM %s", (r.get("u"), bid))
                    if c.fetchone(): continue
                    c.execute("INSERT INTO source_docs(book_id,source_type,url,content) VALUES (%s,%s,%s,%s)", (bid, "kimi-v2:" + (r.get("t") or "doc"), r.get("u"), r.get("c")))
                    n["docs"] += 1
            for r in d["links"]:
                bid = book(r["b"], r.get("k"))
                if bid: c.execute("UPDATE books SET free_url=%s WHERE id=%s", (r["u"], bid)); n["links"] += 1
            for r in d["flags"]:
                bid = book(r["b"], r.get("k"))
                if bid:
                    c.execute("UPDATE books SET flags=(SELECT array_agg(DISTINCT x) FROM unnest(coalesce(flags,'{}') || ARRAY[%s]) x) WHERE id=%s", (r["f"], bid)); n["flags"] += 1
            for r in d.get("proposals", []):
                c.execute("INSERT INTO ingest_rows(batch,kind,payload) VALUES (%s,'gene_proposal',%s)", (bname, json.dumps(r)))
            log(f"kimiv2 {bname}: {n}")

# ---------- neon v3 (receipt-backed Story DNA, vibes, 11 scales, reader verdicts, co-loves) ----------
# NEON_V3="neon_sf_20261126_01,neon_sf_20261228_02" loads ingest/neon_v3/<batch>.json.
# confirm/add -> source neon-v3, shown, confidence 0.92, evidence = [{u, q}].
# reject -> neon-v3 row state rejected, hides claude-v1 non-fact guesses.
def step_neonv3(db):
    batches = [b.strip() for b in os.environ.get("NEON_V3", "neon_sf_20261126_01,neon_sf_20261228_02").split(",") if b.strip()]
    with db.cursor() as c:
        gids = gene_id_map(c)
        c.execute("SELECT to_regclass('public.evidence') IS NOT NULL")
        has_ev = bool(c.fetchone()[0])
        def book(slug, olk, title=None, author=None):
            if slug:
                c.execute("SELECT id FROM books WHERE slug=%s", (slug,)); r = c.fetchone()
                if r: return r[0]
            if olk:
                c.execute("SELECT id FROM books WHERE ol_key=%s", (olk,)); r = c.fetchone()
                if r: return r[0]
            if title:
                c.execute("SELECT id FROM books WHERE lower(title)=lower(%s) AND excluded_reason IS NULL ORDER BY (tier='core') DESC, readers DESC NULLS LAST LIMIT 1", (title,))
                r = c.fetchone()
                if r: return r[0]
            return None
        for bname in batches:
            p = os.path.join(HERE, "neon_v3", bname + ".json")
            if not os.path.exists(p):
                log(f"neonv3 skip missing {p}"); continue
            d = json.load(open(p, encoding="utf-8"))
            n = {"confirm": 0, "add": 0, "reject": 0, "hidden_v1": 0, "kept_fact": 0, "nobook": 0, "scales": 0, "verdicts": 0, "coloves": 0, "docs": 0, "links": 0, "flags": 0}
            for r in d.get("genes", []):
                bid = book(r.get("b"), r.get("k"), r.get("t"), r.get("a")); gid = gids.get(r["g"])
                if not bid or not gid: n["nobook"] += 1; continue
                ev_list = r.get("e") or []
                ev = json.dumps(ev_list, ensure_ascii=False)
                v = r["v"]
                state = "rejected" if v == "reject" else "shown"
                conf = 0.92 if v != "reject" else 0.0
                pres = r.get("p") if v != "reject" else -1
                c.execute("""INSERT INTO book_genes(book_id,gene_id,source,presence,confidence,state,evidence) VALUES (%s,%s,'neon-v3',%s,%s,%s,%s)
                             ON CONFLICT (book_id,gene_id,source) DO UPDATE SET presence=EXCLUDED.presence, confidence=EXCLUDED.confidence,
                             state=EXCLUDED.state, evidence=EXCLUDED.evidence""", (bid, gid, pres if pres is not None else 1, conf, state, ev))
                n[v] = n.get(v, 0) + 1
                if v == "reject":
                    if r["g"] in KEEP_ON_REJECT: n["kept_fact"] += 1
                    else:
                        c.execute("UPDATE book_genes SET state='hidden' WHERE book_id=%s AND gene_id=%s AND source='claude-v1' AND state='shown'", (bid, gid))
                        n["hidden_v1"] += c.rowcount
                elif has_ev and ev_list:
                    tk = "vibe" if r["g"].startswith("vibe_") else "gene"
                    e0 = ev_list[0]
                    c.execute("""INSERT INTO evidence(book_id,target_kind,target,value,source,strength,polarity,receipt_url,receipt_text,license)
                                 VALUES (%s,%s,%s,'','neon-v3',0.92,1,%s,%s,'public-quote')
                                 ON CONFLICT (book_id,target_kind,target,source,value) DO UPDATE
                                 SET strength=EXCLUDED.strength, receipt_url=EXCLUDED.receipt_url, receipt_text=EXCLUDED.receipt_text, fetched_at=now()""",
                              (bid, tk, r["g"], e0.get("u"), (e0.get("q") or "")[:500] or None))
            for r in d.get("scales", []):
                bid = book(r.get("b"), r.get("k"))
                if not bid or r.get("x") is None: continue
                c.execute("""INSERT INTO book_scales(book_id,scale,value,source) VALUES (%s,%s,%s,'neon-v3')
                             ON CONFLICT (book_id,scale,source) DO UPDATE SET value=EXCLUDED.value""", (bid, r["s"], r["x"])); n["scales"] += 1
            if has_ev:
                for r in d.get("verdicts", []):
                    bid = book(r.get("b"), r.get("k"))
                    if not bid: continue
                    for vk in r.get("vk") or []:
                        c.execute("""INSERT INTO evidence(book_id,target_kind,target,value,source,strength,polarity,receipt_url,receipt_text,license)
                                     VALUES (%s,'verdict',%s,%s,'neon-v3',0.85,%s,%s,%s,'public-reader-quote')
                                     ON CONFLICT (book_id,target_kind,target,source,value) DO NOTHING""",
                                  (bid, vk, str(r.get("cid") or ""), -1 if vk in ("hype","slog","notme","quit") else 1, r.get("u"), (r.get("q") or "")[:500] or None))
                        n["verdicts"] += 1
            for r in d.get("docs", []):
                for b in r.get("b") or [None]:
                    bid = book(b, None) if b else None
                    c.execute("SELECT 1 FROM source_docs WHERE url IS NOT DISTINCT FROM %s AND book_id IS NOT DISTINCT FROM %s", (r.get("u"), bid))
                    if c.fetchone(): continue
                    c.execute("INSERT INTO source_docs(book_id,source_type,url,content) VALUES (%s,%s,%s,%s)", (bid, "neon-v3:" + (r.get("t") or "doc"), r.get("u"), r.get("c")))
                    n["docs"] += 1
            for r in d.get("links", []):
                bid = book(r.get("b"), r.get("k"))
                if bid and (r.get("ap") or r.get("u")):
                    c.execute("UPDATE books SET free_url=COALESCE(free_url,%s) WHERE id=%s", (r["u"], bid)); n["links"] += 1
            for r in d.get("flags", []):
                bid = book(r.get("b"), r.get("k"))
                if bid:
                    c.execute("UPDATE books SET flags=(SELECT array_agg(DISTINCT x) FROM unnest(coalesce(flags,'{}') || ARRAY[%s]) x) WHERE id=%s", (r["f"], bid)); n["flags"] += 1
            for r in d.get("co_loves", []):
                c.execute("INSERT INTO ingest_rows(batch,kind,payload) VALUES (%s,'co_love',%s)", (bname, json.dumps(r, ensure_ascii=False))); n["coloves"] += 1
            for r in d.get("proposals", []):
                c.execute("INSERT INTO ingest_rows(batch,kind,payload) VALUES (%s,'gene_proposal',%s)", (bname, json.dumps(r, ensure_ascii=False)))
            log(f"neonv3 {bname}: {n}")

# ---------- gene fill (editorial picks for thin genes) ----------
# GENE_FILL="seq_01,..." loads ingest/claude_v2/<batch>.json rows {ref,title,author,gene,confidence,why}.
# ref = book slug or /works/ key; null ref -> Open Library title+author lookup, added as a catalog book.
# Rows land as source claude-v2, state shown, evidence = the one-line why.
def step_genefill(db):
    batches = [b for b in os.environ.get("GENE_FILL", "").split(",") if b]
    with db.cursor() as c:
        gids = gene_id_map(c)
        for bname in batches:
            d = json.load(open(os.path.join(HERE, "claude_v2", bname + ".json")))
            n = {"rows": 0, "linked": 0, "new_books": 0, "nobook": 0, "nogene": 0}
            cache = {}
            for r in d["rows"]:
                n["rows"] += 1
                gid = gids.get(r["gene"])
                if not gid: n["nogene"] += 1; continue
                ref = r.get("ref"); key = ref or (norm(r["title"]), norm(r["author"]))
                if key in cache: bid = cache[key]
                else:
                    bid = None
                    try:
                        if ref:
                            c.execute("SELECT id FROM books WHERE slug=%s OR ol_key=%s", (ref, ref)); h = c.fetchone(); bid = h[0] if h else None
                        if not bid:
                            c.execute("SELECT id FROM books WHERE lower(title)=lower(%s) AND excluded_reason IS NULL ORDER BY (tier='core') DESC, readers DESC NULLS LAST LIMIT 1", (r["title"],))
                            h = c.fetchone()
                            if h: bid = h[0]
                        if not bid:
                            doc = ol_match(r["title"], r["author"])
                            if doc and doc.get("author_name"):
                                slug = slugify(doc.get("title") or r["title"])
                                c.execute("SELECT 1 FROM books WHERE slug=%s", (slug,))
                                if c.fetchone(): slug = slugify((doc.get("title") or r["title"]) + " " + doc["author_name"][0].split()[-1])
                                bid, created = upsert_book(c, slug=slug, title=doc.get("title") or r["title"], author=doc["author_name"][0],
                                                           year=doc.get("first_publish_year"), series=None, series_no=None, tier="catalog", doc=doc, source="claude-v2")
                                n["new_books"] += created
                    except Exception as e:
                        log("  genefill error", r.get("title"), repr(e)[:200])
                    cache[key] = bid
                if not bid: n["nobook"] += 1; continue
                c.execute("""INSERT INTO book_genes(book_id,gene_id,source,presence,confidence,state,evidence) VALUES (%s,%s,'claude-v2',1,%s,'shown',%s)
                             ON CONFLICT (book_id,gene_id,source) DO UPDATE SET confidence=EXCLUDED.confidence, state=EXCLUDED.state, evidence=EXCLUDED.evidence""",
                          (bid, gid, float(r.get("confidence") or 0.7), r.get("why")))
                n["linked"] += 1
            log(f"genefill {bname}: {n}")

# ---------- descriptions ----------
def clean_desc(d):
    if isinstance(d, dict): d = d.get("value")
    if not d: return None
    d = re.split(r"\n-{3,}|\n\*{3,}|\(\[source\]|\[source\]", d)[0]
    d = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", d)
    d = re.sub(r"\s+", " ", d).strip()
    return d[:1500] or None

def step_desc(db):
    with db.cursor() as c:
        c.execute("""SELECT id, ol_key FROM books WHERE ol_key IS NOT NULL AND description IS NULL AND genre='sf'
                     ORDER BY (tier='core') DESC, readers DESC NULLS LAST LIMIT %s""", (DESC_LIMIT,))
        rows = c.fetchall(); got = 0
        for i, (bid, key) in enumerate(rows):
            w = get(f"https://openlibrary.org{key}.json")
            d = clean_desc((w or {}).get("description"))
            if d:
                c.execute("UPDATE books SET description=%s WHERE id=%s", (d, bid)); got += 1
            else:
                c.execute("UPDATE books SET description='' WHERE id=%s", (bid,))
            if i % 200 == 0: log(f"desc {i}/{len(rows)} ({got} found)")
        log(f"desc: {got} of {len(rows)} books now have a description")

# ---------- prune (catalog quality) ----------
SF_STRONG = ("science fiction", "space opera", "cyberpunk", "steampunk", "dystopia", "time travel", "extraterrestrial",
    "interplanetary", "interstellar", "space warfare", "space colon", "space ships", "spaceships", "androids", "cyborgs",
    "robots", "artificial intelligence", "post-apocalyptic", "apocalyptic", "litrpg", "virtual reality", "galactic",
    "life on other planets", "human-alien", "alien romance", "first contact", "genetic engineering", "clones", "nanotech")
OTHER = ("fantasy", "magic", "wizard", "witch", "dragon", "elves", "fairies", "fairy tale", "vampire", "werewol", "ghost",
    "horror", "paranormal", "supernatural", "demon", "mythology", "thriller", "mystery", "historical fiction")
NONFIC = ("nonfiction", "non-fiction", "authorship", "authors, american", "biography", "programming", "computer software",
    "textbook", "essays", "literary criticism", "study and teaching", "philosophy", "economics", "computer", "neural network",
    "data processing", "engineering", "technology", "popular works", "handbooks", "congresses", "research", "examinations")
NON_LATIN = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff]")

def prune_reason(title, subjects):
    if NON_LATIN.search(title or ""): return "non-english"
    subj = [s.lower() for s in subjects or []]
    sf = sum(1 for s in subj if any(h in s for h in SF_STRONG))
    other = sum(1 for s in subj if any(h in s for h in OTHER))
    nonfic = sum(1 for s in subj if "fiction" not in s and any(h in s for h in NONFIC))
    if any("fiction" in s and "nonfiction" not in s and "non-fiction" not in s for s in subj): nonfic = min(nonfic, 1)
    if sf == 0: return "no-sf-subject"
    if nonfic >= 2 and nonfic >= sf: return "non-fiction"
    if other >= 3 * sf or (other >= 2 and sf == 1): return "mostly-other-genre"
    return None

def step_prune(db):
    with db.cursor() as c:
        c.execute("SELECT id, title, author, readers, subjects FROM books WHERE tier='catalog'")
        rows = c.fetchall(); counts = {}; flagged = []
        # editorial picks (claude-v2 fill/vibes, kimi-v2 and neon-v3 evidenced) were chosen by hand as sci-fi; never prune them on OL subjects
        c.execute("SELECT DISTINCT book_id FROM book_genes WHERE state='shown' AND source IN ('claude-v2','kimi-v2','neon-v3')")
        keep = {x[0] for x in c.fetchall()}
        for bid, title, author, readers, subj in rows:
            r = None if bid in keep else prune_reason(title, subj)
            if r:
                counts[r] = counts.get(r, 0) + 1; flagged.append((readers or 0, title, author, r))
            c.execute("UPDATE books SET excluded_reason=%s WHERE id=%s AND excluded_reason IS DISTINCT FROM %s", (r, bid, r))
        c.execute("""SELECT b.id, b.title FROM books b WHERE b.tier='catalog' AND EXISTS (SELECT 1 FROM books k WHERE k.tier='core'
                     AND k.excluded_reason IS NULL AND lower(regexp_replace(k.title,'[^a-zA-Z0-9]','','g'))=lower(regexp_replace(b.title,'[^a-zA-Z0-9]','','g'))
                     AND lower(split_part(k.author,' ',1))=lower(split_part(b.author,' ',1)))""")
        dups = c.fetchall()
        for bid, _ in dups:
            c.execute("UPDATE books SET excluded_reason='dup-of-core' WHERE id=%s", (bid,))
        if dups: counts["dup-of-core"] = len(dups); log("prune: catalog copies of core books:", "; ".join(t for _, t in dups[:30]))
        log(f"prune: {len(rows)} catalog rows, {len(flagged) + len(dups)} flagged", counts)
        flagged.sort(reverse=True)
        log("PRUNE most-read flagged:"); [log("  ", r, t, a, n) for n, t, a, r in flagged[:40]]
        c.execute("SELECT title, author, readers FROM books WHERE tier='catalog' AND excluded_reason IS NULL ORDER BY readers DESC NULLS LAST LIMIT 40")
        log("PRUNE most-read kept:"); [log("  ", *x) for x in c.fetchall()]

# ---------- export ----------
def step_export(db):
    proto = json.load(open(os.path.join(HERE, "proto_map.json")))
    axm = json.load(open(os.path.join(HERE, "axis_map.json")))
    AXN = ["action", "weird", "density", "pace", "scale"]
    def axes(slugs):
        S = set(slugs)
        return [max(1, min(5, round(3.25 + 0.6 * (len(S & set(axm[a]["plus"])) - len(S & set(axm[a]["minus"])))))) for a in AXN]
    rev = {}
    for tag, gl in proto.items():
        if tag.startswith("_"): continue
        for g in gl: rev.setdefault(g, set()).add(tag)
    os.makedirs(OUT+"/data", exist_ok=True)
    with db.cursor() as c:
        c.execute("""SELECT b.id,b.slug,b.title,b.author,b.year,b.series,b.series_no,b.cover_id,b.ol_key,b.description,b.tier,b.readers,b.free_url,b.flags,
                       COALESCE(json_agg(json_build_object('slug',g.slug,'confidence',round(bg.confidence::numeric,2),'source',bg.source)
                         ORDER BY bg.confidence DESC, g.id) FILTER (WHERE g.id IS NOT NULL AND bg.state='shown'), '[]')
                     FROM books b LEFT JOIN book_genes bg ON bg.book_id=b.id LEFT JOIN genes g ON g.id=bg.gene_id
                     WHERE b.genre='sf' AND b.excluded_reason IS NULL GROUP BY b.id ORDER BY (b.tier='core') DESC, b.readers DESC NULLS LAST, b.id""")
        full, lite = [], []
        for (bid, slug, title, author, year, series, sno, cover, olk, desc, tier, readers, free_url, flags, genes) in c.fetchall():
            seen = {}; ver = {g["slug"] for g in genes if g.get("source") in ("kimi-v2", "neon-v3")}
            for g in genes:
                if g["slug"] not in seen or g["confidence"] > seen[g["slug"]]["confidence"]: seen[g["slug"]] = g
            gl = [{"slug": g["slug"], "confidence": float(g["confidence"]), **({"verified": True} if g["slug"] in ver else {})} for g in seen.values()]
            tags = sorted({t for g in gl for t in rev.get(g["slug"], ())})
            rec = {"id": slug, "title": title, "author": author, "year": year, "series": series,
                   "series_index": float(sno) if sno is not None else None, "cover_id": cover, "ol_key": olk,
                   "description": desc or None, "genes": gl, "tags": tags, "ax": axes(g["slug"] for g in gl) if gl else None,
                   "tier": tier, "readers": readers, "free_url": free_url, "flags": flags or []}
            (full if gl else lite).append(rec)
        meta = {"generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "genre": "sf",
                "note": "genes are editorial (claude-v1) or swarm tags with confidence, not reader votes; tags = app prototype tags derived from genes; ax = five feel axes (action, weird, density, pace, scale) derived from genes via axis_map.json."}
        global EXPORTED; EXPORTED = full
        json.dump({**meta, "count": len(full), "books": full}, open(OUT+"/data/books_sf.json", "w"), ensure_ascii=False, separators=(",", ":"))
        json.dump({**meta, "count": len(lite), "books": [{k: r[k] for k in ("id","title","author","year","cover_id","ol_key","readers")} for r in lite]},
                  open(OUT+"/data/catalog_sf.json", "w"), ensure_ascii=False, separators=(",", ":"))
        c.execute("""SELECT (SELECT count(*) FROM books WHERE genre='sf' AND excluded_reason IS NULL), (SELECT count(*) FROM books WHERE tier='core' AND excluded_reason IS NULL),
                     (SELECT count(*) FROM books WHERE tier='catalog' AND excluded_reason IS NULL), (SELECT count(*) FROM books WHERE coalesce(description,'')<>''),
                     (SELECT count(*) FROM book_genes WHERE state='shown'), (SELECT count(*) FROM book_genes),
                     (SELECT count(DISTINCT gene_id) FROM book_genes WHERE state='shown'), (SELECT count(*) FROM genes WHERE genre='sf')""")
        t = c.fetchone()
        log(f"export: {len(full)} books with shown genes, {len(lite)} catalog-only")
        log(f"TOTALS books={t[0]} core={t[1]} catalog={t[2]} with_desc={t[3]} shown_links={t[4]} all_links={t[5]} genes_in_use={t[6]}/{t[7]}")


# ---------- dump (copy the export out through the job log, a slice at a time) ----------
EXPORTED = []
def step_dump(db):
    if not EXPORTED: step_export(db)
    a = int(os.environ.get("DUMP_FROM", "0")); n = int(os.environ.get("DUMP_N", "240"))
    for r in EXPORTED[a:a + n]:
        print("DUMP " + json.dumps(r, ensure_ascii=True, separators=(",", ":")), flush=True)
    log(f"dump: rows {a}..{min(a + n, len(EXPORTED))} of {len(EXPORTED)}")

# ---------- growdump (new print books still without shown genes, for editorial tagging) ----------
def step_growdump(db):
    a = int(os.environ.get("DUMP_FROM", "0")); n = int(os.environ.get("DUMP_N", "150"))
    with db.cursor() as c:
        c.execute("""SELECT b.slug, b.title, b.author, b.year, b.readers, b.description, b.subjects FROM books b
                     WHERE b.source='openlibrary-print' AND b.excluded_reason IS NULL AND b.genre='sf'
                       AND NOT EXISTS (SELECT 1 FROM book_genes bg WHERE bg.book_id=b.id AND bg.state='shown')
                     ORDER BY b.readers DESC NULLS LAST, b.id OFFSET %s LIMIT %s""", (a, n))
        rows = c.fetchall()
        for slug, title, author, year, readers, desc, subj in rows:
            print("GROW " + json.dumps({"ref": slug, "t": title, "a": author, "y": year, "r": readers,
                  "d": (desc or "")[:280], "s": (subj or [])[:12]}, ensure_ascii=True, separators=(",", ":")), flush=True)
        log(f"growdump: {len(rows)} rows from {a}")

# ---------- rename (keep curated app ids stable) ----------
# RENAME="new-slug:wanted-slug,..." moves a stale row off wanted-slug, then gives it to new-slug.
def step_rename(db):
    pairs = [x.split(":") for x in os.environ.get("RENAME", "").split(",") if ":" in x]
    with db.cursor() as c:
        for src, dst in pairs:
            c.execute("SELECT id FROM books WHERE slug=%s", (src,))
            if not c.fetchone(): log("  rename skip, no", src); continue
            c.execute("UPDATE books SET slug=%s WHERE slug=%s", (dst + "-stale", dst))
            c.execute("UPDATE books SET slug=%s WHERE slug=%s", (dst, src))
            log("  renamed", src, "->", dst)
    db.commit()

# ---------- peek (quality review in logs) ----------
def step_peek(db):
    with db.cursor() as c:
        c.execute("SELECT title, author, year, readers FROM books WHERE tier='catalog' AND excluded_reason IS NULL ORDER BY readers DESC NULLS LAST LIMIT 40")
        log("PEEK top catalog by readers:"); [log("  ", *r) for r in c.fetchall()]
        c.execute("SELECT title, author, year, readers FROM books WHERE tier='catalog' AND excluded_reason IS NULL ORDER BY random() LIMIT 40")
        log("PEEK random catalog:"); [log("  ", *r) for r in c.fetchall()]
        c.execute("SELECT title, author, left(coalesce(description,''),90) FROM books WHERE tier='core' ORDER BY random() LIMIT 8")
        log("PEEK core sample:"); [log("  ", *r) for r in c.fetchall()]
        c.execute("SELECT g.slug, count(*) FROM book_genes bg JOIN genes g ON g.id=bg.gene_id WHERE bg.source='ol-subjects' GROUP BY 1 ORDER BY 2 DESC LIMIT 25")
        log("PEEK subject genes:", ", ".join(f"{a}={b}" for a, b in c.fetchall()))
        c.execute("SELECT title, author FROM books b WHERE EXISTS (SELECT 1 FROM book_genes bg JOIN genes g ON g.id=bg.gene_id WHERE bg.book_id=b.id AND g.slug IN ('harem','reverse_harem','erotic_sci_fi','alien_romance')) LIMIT 30")
        log("PEEK adult sub-genre books:"); [log("  ", *r) for r in c.fetchall()]

def main():
    db = conn()
    with db.cursor() as c:
        c.execute(SCHEMA)
    for s in STEPS:
        t = time.time(); log(f"== {s}")
        globals()["step_" + s](db)
        log(f"== {s} done in {int(time.time()-t)}s")
    log("ALL DONE")

if __name__ == "__main__":
    main()
