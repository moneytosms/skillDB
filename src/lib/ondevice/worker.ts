import { TransformersJSWorkerHandler } from '@browser-ai/transformers-js';

// Inference runs here so the UI never janks. Created with new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }).
const handler = new TransformersJSWorkerHandler();
self.onmessage = (msg: MessageEvent) => handler.onmessage(msg);
