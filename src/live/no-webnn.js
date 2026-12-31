// Stands in for oidn-webgpu's WebNN engine, which clean.js never asks for (see rspack.config.mjs).
export class WebNNUNetExecutor { constructor() { throw new Error('WebNN is not part of this site'); } }
