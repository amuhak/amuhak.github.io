// Proves src/shops/post/mlkem.js and seal.js against Node's OpenSSL, in both directions. node scripts/post_verify.mjs [rounds]
import c from 'node:crypto';
import assert from 'node:assert/strict';
import * as my from '../src/shops/post/mlkem.js';
import { makeDevice, seal, open } from '../src/shops/post/seal.js';
const rounds = +process.argv[2] || 200, rnd = n => new Uint8Array(c.randomBytes(n)), eq = (a, b, m) => assert.deepEqual(Buffer.from(a), Buffer.from(b), m), time = {};
const run = (k, f) => { const t = performance.now(), r = f(); time[k] = (time[k] || 0) + performance.now() - t; return r; };

for (const n of [0, 1, 71, 72, 73, 135, 136, 137, 168, 500]) { const d = rnd(n); eq(my.sha3_256(d), c.hash('sha3-256', d, 'buffer')); eq(my.sha3_512(d), c.hash('sha3-512', d, 'buffer')); eq(my.shake256(300, d), c.createHash('shake256', { outputLength: 300 }).update(d).digest()); }
console.log('SHA3-256, SHA3-512, SHAKE256: equal to Node on 10 lengths');

for (let i = 0; i < rounds; i++) {
    const seed = rnd(64), mine = run('keygen', () => my.keygen(seed)), priv = c.createPrivateKey({ key: Buffer.from(seed), format: 'raw-seed', asymmetricKeyType: 'ml-kem-768' }), pub = c.createPublicKey(priv);
    eq(mine.pub, pub.export({ format: 'raw-public' }), 'same seed, same public key');
    const theirs = c.createPublicKey({ key: Buffer.from(mine.pub), format: 'raw-public', asymmetricKeyType: 'ml-kem-768' });
    const a = c.encapsulate(theirs); eq(run('decapsulate', () => my.decapsulate(mine.sec, new Uint8Array(a.ciphertext))), a.sharedKey, 'Node seals, we open');
    const b = run('encapsulate', () => my.encapsulate(mine.pub)); eq(c.decapsulate(priv, b.ct), b.secret, 'we seal, Node opens');
    const bad = b.ct.slice(); bad[c.randomInt(1088)] ^= 1 << c.randomInt(8); const x = my.decapsulate(mine.sec, bad); eq(x, c.decapsulate(priv, bad), 'same implicit rejection'); assert.notDeepEqual(x, b.secret);
}
console.log(`ML-KEM-768: ${rounds} key pairs equal; Node to us, us to Node, and tampered ciphertexts all agree`);
console.log(Object.entries(time).map(([k, v]) => `${k} ${(v / rounds).toFixed(2)} ms`).join(', '));
assert.throws(() => my.encapsulate(new Uint8Array(1184).fill(255)), /bad public key/);

const text = 'Rain again. 雨、また。 ☂', two = [makeDevice(), makeDevice()], held = await seal(text, two.map(d => ({ id: d.id, pub: d.pub })));
for (const d of two) {
    assert.equal(await open(held.payload, held.keys[d.id], d.sec), text);
    // The same envelope opened with nothing but Node
    const w = Buffer.from(held.keys[d.id]), key = c.createPrivateKey({ key: Buffer.from(d.seed), format: 'raw-seed', asymmetricKeyType: 'ml-kem-768' });
    const gcm = (k, x) => { const o = c.createDecipheriv('aes-256-gcm', k, x.subarray(0, 12)); o.setAuthTag(x.subarray(-16)); return Buffer.concat([o.update(x.subarray(12, -16)), o.final()]); };
    assert.equal(gcm(gcm(c.decapsulate(key, w.subarray(0, 1088)), w.subarray(1088)), Buffer.from(held.payload)).toString(), text);
}
await assert.rejects(open(held.payload, held.keys[two[0].id], two[1].sec)); const cut = held.payload.slice(); cut[20] ^= 1; await assert.rejects(open(cut, held.keys[two[0].id], two[0].sec));
console.log(`Letter: both devices and plain Node open it; wrong device and changed bytes are refused. ${new TextEncoder().encode(text).length} bytes in, ${held.payload.length} sealed, ${held.keys[two[0].id].length} per device key`);
