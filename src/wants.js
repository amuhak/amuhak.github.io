// What the visitor's system asks for: less motion, less data. The speed test opens the pages with ?test and measures everything all the same; its start page says so.
const all = /[?&]test\b/.test(location.search);
export const reduced = !all && matchMedia('(prefers-reduced-motion: reduce)').matches, saver = !all && !!navigator.connection?.saveData;
