// The two ends of the line. Secret keys never leave this worker; the page, playing the office, only gets what is posted.
import { makeDevice, makeSender, seal, open } from './seal.js';
postMessage({}); const devices = new Map(), me = makeSender();
onmessage = async ({ data: { id, op, ...a } }) => {
    try {
        let r;
        if (op === 'devices') { r = []; for (let i = 0; i < a.count; i++) { const d = await makeDevice(); devices.set(d.id, d); r.push({ id: d.id, pub: d.pub }); } }
        if (op === 'seal') r = await seal(a.text, a.to, await me, a.chat);
        if (op === 'open') r = await open(a.payload, a.key, devices.get(a.device));
        postMessage({ id, r });
    } catch (e) { postMessage({ id, error: String(e) }); }
};
