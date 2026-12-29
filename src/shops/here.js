// A worker's first message says that its files have arrived; it sends it before it works out anything. If they do not come, or the visitor leaves first, open() fails, as it does for a lost picture, and the projects page takes over.
export const here = (w, signal) => new Promise((ok, no) => {
    const end = e => { w.terminate(); no(e); }; w.addEventListener('error', end); signal?.addEventListener('abort', () => end(new DOMException('left', 'AbortError')), { once: true });
    w.addEventListener('message', () => { w.removeEventListener('error', end); ok(); }, { once: true });
});
