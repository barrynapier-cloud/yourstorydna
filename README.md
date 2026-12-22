# yourstorydna.com

The live site for The Library ("Discover your Story DNA").

Everything in `site/` is served at https://yourstorydna.com from Barry's Hostinger VPS.
The server checks this repo every minute and copies `site/` live, so **publishing = push to `main`**.

- Build the app in the project files (`the-library-app/ui3`, `python3 ui3/build.py lineage`), then copy `ui3/lineage.html` to `site/index.html` here and push.
- Nothing secret goes in this repo. It is public.

Server setup (Hostinger VPS, Docker): project `library-web` runs Caddy with automatic HTTPS and the `sync` service that pulls this repo.

## API (`api/`) & App v38 ("The Living Reading Companion: Full Book Actions, Currently Reading & Notes, Series Order, Personal Book-Passing & Community Pulse")

`api/server.js` runs on the VPS as the `api` service and is reachable at `/api/*`:
- `GET /api/auth/me`, `POST /api/auth/google`, `POST /api/auth/logout`, `PUT /api/me/state`, `PUT /api/me/profile`: Real Google Identity Services RS256 sign-in, 90-day `HttpOnly` sessions (`sdna_user`), non-destructive local + cloud Story DNA merge (including `Currently Reading` and per-book `Reader Notes`), and debounced cross-device genome auto-sync.
- `GET /u/<handle>`, `GET /api/passport/<handle>`, `GET /api/pulse`, `GET /api/og?u=<handle>`: Permanent Public DNA Passports (`https://yourstorydna.com/u/<handle>`) with `Currently Reading` shelves, reader notes, live `% DNA Resonance`, dynamic `1200x630` PNG Open Graph social preview cards, 1-tap Two-Reader DNA Splice, 1-tap Friend connect, and live Community Pulse discovery.
- `GET /api/friends/search`, `POST /api/friends/add`, `DELETE /api/friends/<handle>`, `POST /api/friends/send`, `POST /api/inbox/<id>/dismiss`: Real Friend shelves, live Story DNA affinity ranking, and a 1-tap Book Passing Inbox with personal notes (`deploy/001_readers.sql`).
- Full 3D Book Detail Companion (`openBook` in `site/index.html`): live `XX% DNA Match` badge, `Start reading` (`Currently Reading`), `Add to my DNA`, `Ask Librarian`, `Share`, `Send to friend` with personal note, cloud-synced reading notes, and multi-book **Series Reading Order** rails (`Start at #1` guardrails).
- `POST /api/sample` runs validated Story DNA lookup & character prompts across 6 genres (Sci-fi, Fantasy, Thriller & mystery, Horror & weird, Literary fiction, Historical & adventure).
- `POST /api/chat` powers **The Librarian** (`site/librarian.js`) over `api/library.json` (2,748 books, 524 genes + Vibes), supporting live SSE token streaming, active Reader Genome awareness (skips already-read books), and inline 1-tap `+ Queue` buttons.
- `POST /api/media-dna` translates films, TV shows, anime, and games into Story DNA genes + matching books.
- `POST /api/scan-shelf` extracts book spines/covers from bookshelf or Kindle photos via Claude Vision.
- `GET /api/cover` resolves official high-res publisher book jackets (Apple Books `600x900` + Open Library) for newly researched books or fallback covers.
- `GET /api/og` renders dynamic `1200x630` PNG Open Graph social preview cards (`@resvg/resvg-wasm` + bundled Unbounded/Manrope TTF fonts), and `GET /u/<handle>|/?u=*|?splice=*|?book=*|?gene=*` injects personalized Open Graph & Twitter Card meta tags for link unfurling.
- `GET /api/books`, `GET /api/books/found`, `PUT /api/books/<id>` store and serve reader-researched books (`site_books`).
- `site/data/catalog_extra.json` hydrates the 2,667-book extended catalog in parallel (`<link rel="preload">`) after `0ms` first paint from the 81-book inline Hero seed (`index.html` reduced from 956 KB to ~502 KB), while `site/manifest.webmanifest` + `site/sw.js` make The Library an installable, offline-capable PWA.
- **Pick by Vibe** + **Blind Date with a Book** + **Get or Borrow** fulfillment links (Libby free library borrow, Bookshop.org, Kindle/Amazon, Audiobook, Open Library) + cross-genre Collector Card unlocks across all 6 genres.

`site/claude-shim.js` gives the page the same `window.claude.use()` calls it has inside the Claude preview, backed by this API. The server adds the script tag to `index.html` automatically. Code changes here go live within a minute; the API restarts itself.

## API v2 (Nov 26)

- `GET /api/books/found`: public list of books research has resolved (custom:1), for every reader.
- `POST /api/research {q, tags, axes}`: Perplexity Sonar research, then Claude gene tagging; saves the book to site_books (custom:1, unv:1). Daily cap and per-IP limit.
- `/api/admin/*`: Google sign-in (env `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS`), encrypted API keys in site_secrets (env `KEYS_SECRET`), settings in site_settings, usage in site_usage.
- `/api/sample` uses settings.lookupModel for the book lookup prompt and settings.deepModel for everything else.
- Keys are read from the database first, then env (`ANTHROPIC_API_KEY`, `PERPLEXITY_API_KEY`). No secret ever lives in this repo.
