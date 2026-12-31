// The 784-10-10 network from github.com/amuhak/BackPropagation: ReLU, then softmax. Weights are int8, one scale per row.
import { scale } from './net.js';
export function network(bytes) {
    const w1 = new Int8Array(bytes, 0, 7840), w2 = new Int8Array(bytes, 7840, 100), hidden = new Float32Array(10), out = new Float32Array(10);
    return {
        hidden, out, weight: (h, i) => w1[h * 784 + i] * scale.s1[h],
        read(x) {
            for (let h = 0; h < 10; h++) { let z = 0; for (let i = 0; i < 784; i++) if (x[i]) z += w1[h * 784 + i] * x[i]; hidden[h] = Math.max(0, z * scale.s1[h] + scale.b1[h]); }
            let sum = 0; for (let o = 0; o < 10; o++) { let z = 0; for (let h = 0; h < 10; h++) z += w2[o * 10 + h] * hidden[h]; sum += out[o] = Math.exp(z * scale.s2[o] + scale.b2[o]); }
            for (let o = 0; o < 10; o++) out[o] /= sum; return out.indexOf(Math.max(...out));
        }
    };
}
