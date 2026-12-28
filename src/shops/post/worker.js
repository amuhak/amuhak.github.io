// The two ends of the line. Secret keys never leave this worker; the page, playing the office, only gets what is posted.
import { makeDevice, seal, open } from './seal.js';
const devices = new Map();
onmessage = async ({ data: { id, op, ...a } }) => {
    try {
        let r;
        if (op === 'devices') r = Array.from({ length: a.count }, () => { const d = makeDevice(); devices.set(d.id, d); return { id: d.id, pub: d.pub }; });
        if (op === 'seal') r = await seal(a.text, a.to);
        if (op === 'open') r = await open(a.payload, a.key, devices.get(a.device).sec);
        postMessage({ id, r });
    } catch (e) { postMessage({ id, error: String(e) }); }
};
