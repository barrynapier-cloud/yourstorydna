// Browser shim for yourstorydna.com: wires window.claude.use(), loads The Librarian (/librarian.js)
// and The Observatory v32 suite (/observatory.js) so app rebuilds never drop them.
(function () {
  window.STORYDNA_API = '/api';
  for (const src of ['/librarian.js', '/observatory.js']) {
    if (!document.querySelector(`script[src="${src}"]`)) {
      const s = document.createElement('script'); s.src = src; s.defer = true; document.head.appendChild(s);
    }
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
  if (window.claude) return;
  async function call(url, opts = {}) {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(24000) : undefined;
    const r = await fetch(url, { credentials: 'same-origin', signal, ...opts });
    let j = null;
    try { j = await r.json(); } catch {}
    if (!r.ok) throw { code: r.status === 429 ? 'rate_limited' : r.status, error: j && j.error, message: j && j.message };
    return j || {};
  }
  const sample = {
    async json(prompt, opts) {
      const r = await call('/api/sample', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt, ...(opts || {}) }),
      });
      return r.json;
    },
  };
  const db = {
    collection(name) {
      if (name !== 'books') throw new Error('unknown collection');
      return {
        limit(n) {
          return {
            async get() {
              const r = await call('/api/books?limit=' + (n | 0));
              return { docs: (r.docs || []).map(d => ({ data: () => d })) };
            },
          };
        },
        doc(id) {
          return {
            set(data) {
              return call('/api/books/' + encodeURIComponent(id), {
                method: 'PUT',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(data),
              });
            },
          };
        },
      };
    },
  };
  window.claude = {
    async use(cap) {
      if (cap === 'sample') return sample;
      if (cap === 'db') return db;
      return null;
    },
  };
})();
