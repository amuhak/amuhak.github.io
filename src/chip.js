// What draws here. Without hardware acceleration, or without a driver, a browser draws on the processor, and the name of its chip says so.
export const soft = name => /swiftshader|llvmpipe|softpipe|lavapipe|basic render|software/i.test(name || '');
export const named = gl => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); };
