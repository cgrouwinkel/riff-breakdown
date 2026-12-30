// Lessons live on this device only (IndexedDB), video included.
let db; const open = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open('riff-breakdown', 1); r.onupgradeneeded = () => { r.result.createObjectStore('lessons', { keyPath: 'id' }); r.result.createObjectStore('clips'); }; r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; }));
const run = async (name, mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(name, mode), r = f(t.objectStore(name)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); }); };
export const all = async () => (await run('lessons', 'readonly', (s) => s.getAll())).sort((a, b) => b.made - a.made);
export const get = (id) => run('lessons', 'readonly', (s) => s.get(id));
export const put = (l) => run('lessons', 'readwrite', (s) => s.put(l));
// Safari can lose a stored Blob, so the bytes are kept instead
export const putClip = async (id, blob) => { const bytes = await blob.arrayBuffer(); return run('clips', 'readwrite', (s) => s.put({ bytes, type: blob.type || 'video/mp4' }, id)); };
export const getClip = async (id) => { const c = await run('clips', 'readonly', (s) => s.get(id)); return c ? new Blob([c.bytes], { type: c.type }) : null; };
export const drop = async (id) => { await run('lessons', 'readwrite', (s) => s.delete(id)); await run('clips', 'readwrite', (s) => s.delete(id)); };
