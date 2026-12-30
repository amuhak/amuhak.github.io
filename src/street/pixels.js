// Opens a picture away from the page and gives its bare points back. Only for Firefox: it hands a whole picture to the graphics card for every strip of it, 9 ms each time for a large one.
onmessage = async ({ data: { id, blob } }) => {
    try {
        const m = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { width: w, height: h } = m, g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true, alpha: false }); g.drawImage(m, 0, 0); m.close();
        const { buffer } = g.getImageData(0, 0, w, h).data; postMessage({ id, w, h, buffer }, [buffer]);
    } catch (e) { postMessage({ id, error: String(e) }); }
};
