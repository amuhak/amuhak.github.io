// One letter: a fresh AES-256-GCM key seals the text once; ML-KEM-768 wraps that key once per recipient device.
import { keygen, encapsulate, decapsulate } from './mlkem.js';
import { uuid } from './uuid.js';
async function lock(key, data) { const iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, data)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
async function unlock(key, box) { const k = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.subarray(0, 12) }, k, box.subarray(12))); }

export function makeDevice() { const seed = crypto.getRandomValues(new Uint8Array(64)), { pub, sec } = keygen(seed); return { id: uuid(), pub, sec, seed }; }
/** What the office is handed: { payload, keys: { [device]: wrapped key } }. */
export async function seal(text, devices) {
    const key = crypto.getRandomValues(new Uint8Array(32)), payload = await lock(key, new TextEncoder().encode(text)), keys = {};
    for (const d of devices) { const { secret, ct } = encapsulate(d.pub), w = await lock(secret, key), o = new Uint8Array(ct.length + w.length); o.set(ct); o.set(w, ct.length); keys[d.id] = o; }
    return { payload, keys };
}
export async function open(payload, wrapped, sec) { return new TextDecoder().decode(await unlock(await unlock(decapsulate(sec, wrapped.subarray(0, 1088)), wrapped.subarray(1088)), payload)); }
