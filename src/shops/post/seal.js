// One letter, sealed the way the chat app's client does it (frontend/src/crypto): the text is padded, signed twice, and locked with the chat's AES-256-GCM key.
// That key goes to each device in its own envelope, locked by ML-KEM-768 and ECDH P-256 together, so both would have to be broken. Same bytes, same order.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { keygen, encapsulate, decapsulate } from './mlkem.js';
import { uuid } from './uuid.js';
const S = crypto.subtle, rand = n => crypto.getRandomValues(new Uint8Array(n)), utf = s => new TextEncoder().encode(s), str = b => new TextDecoder().decode(b), EC = { name: 'ECDH', namedCurve: 'P-256' }, DSA = { name: 'ECDSA', namedCurve: 'P-256' }, SHA = { name: 'ECDSA', hash: 'SHA-256' }, TEXT = 0, SYSTEM = 3;
const join = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; }, two = n => [n >> 8 & 255, n & 255];
const b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), raw = async k => new Uint8Array(await S.exportKey('raw', k));

/** Two bytes of header, then at least 255 bytes in all: short letters all weigh the same. */
export function pack(data, type) { const pad = Math.max(0, 255 - 2 - data.length); return join([type & 3, pad], data, rand(pad)); }
export const unpack = b => b.slice(2, b.length - b[1]);
async function lock(key, data) { const iv = rand(12), k = await S.importKey('raw', key, 'AES-GCM', false, ['encrypt']); return join(iv, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, data))); }
async function unlock(key, box) { const k = await S.importKey('raw', key, 'AES-GCM', false, ['decrypt']); return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12) }, k, box.slice(12))); }

async function both(pq, own, theirs, use) { const pub = await S.importKey('raw', theirs, EC, false, []), dh = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: pub }, own, 256)), k = await S.importKey('raw', join(pq, dh), 'HKDF', false, ['deriveKey']); return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf('chatapp-hybrid-v1') }, k, { name: 'AES-GCM', length: 256 }, false, [use]); }
/** [params, 12 iv, 1 length, ephemeral ECDH key, 2 length, ML-KEM ciphertext, AES-GCM]. 0x10: ML-KEM-768 with P-256. */
export async function hybridSeal(data, to) { const e = await S.generateKey(EC, true, ['deriveBits']), { secret, ct } = encapsulate(to.mlkem), k = await both(secret, e.privateKey, to.ecdh, 'encrypt'), iv = rand(12), c = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, data)), eph = await raw(e.publicKey); return join([0x10], iv, [eph.length], eph, two(ct.length), ct, c); }
export async function hybridOpen(box, sec, ecdh) { const n = box[13], p = 14 + n, m = box[p] << 8 | box[p + 1], k = await both(decapsulate(sec, box.slice(p + 2, p + 2 + m)), ecdh, box.slice(14, p), 'decrypt'); return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: box.slice(1, 13) }, k, box.slice(p + 2 + m))); }

export async function makeDevice() { const { pub, sec } = keygen(rand(64)), e = await S.generateKey(EC, false, ['deriveBits']); return { id: uuid(), sec, ecdh: e.privateKey, pub: { ecdh: await raw(e.publicKey), mlkem: pub } }; }
export async function makeSender() { const e = await S.generateKey(DSA, false, ['sign', 'verify']), q = ml_dsa65.keygen(rand(32)); return { ecdsa: e.privateKey, mldsa: q.secretKey, card: { ecdsa: b64(await raw(e.publicKey)), mldsa: b64(q.publicKey), params: { curve: 'P-256', dsaLevel: 'ml-dsa-65' } } }; }

/** What the office is handed: { payload, keys: { [device]: sealed key } }. */
export async function seal(text, devices, me, chat) {
    const key = rand(32), note = pack(utf(JSON.stringify({ chatUuid: chat, key: b64(key), signKey: me.card })), SYSTEM), keys = {}; for (const d of devices) keys[d.id] = await hybridSeal(note, d.pub);
    const body = pack(utf(text), TEXT), sig = utf(JSON.stringify({ ecdsa: b64(new Uint8Array(await S.sign(SHA, me.ecdsa, body))), mldsa: b64(ml_dsa65.sign(body, me.mldsa)), dsaLevel: 'ml-dsa-65' }));
    return { payload: await lock(key, join(two(sig.length), sig, body)), keys };
}
/** The far end. Throws unless both signatures hold. */
export async function open(payload, sealed, device) {
    const note = JSON.parse(str(unpack(await hybridOpen(sealed, device.sec, device.ecdh)))), box = await unlock(un64(note.key), payload), n = box[0] << 8 | box[1], sig = JSON.parse(str(box.slice(2, 2 + n))), body = box.slice(2 + n);
    const k = await S.importKey('raw', un64(note.signKey.ecdsa), DSA, false, ['verify']); if (!await S.verify(SHA, k, un64(sig.ecdsa), body) || !ml_dsa65.verify(un64(sig.mldsa), body, un64(note.signKey.mldsa))) throw Error('The signature does not hold.');
    return str(unpack(body));
}
