import type { LanguageModelV4 } from '@ai-sdk/provider';
import { onDeviceModel, type OnDeviceModel } from './models';

// Nothing here is imported statically from @browser-ai/* or @huggingface/*: both load on the first generation call.

const UNSUPPORTED = 'On-device models need WebGPU (or Chrome 148+ for Gemini Nano). Pick another model.';

let worker: Worker | undefined;

/** One worker for every transformers.js model; the worker handler keeps its own model cache. */
export function sharedWorker(): Worker {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

async function loadModel(modelId: string): Promise<LanguageModelV4> {
  const model: OnDeviceModel | undefined = onDeviceModel(modelId);
  if (!model) throw new Error('Unknown on-device model');
  if (model.runtime === 'transformers') {
    const { transformersJS, doesBrowserSupportTransformersJS } = await import('@browser-ai/transformers-js');
    if (!doesBrowserSupportTransformersJS()) throw new Error(UNSUPPORTED);
    return transformersJS(model.repo!, { device: 'webgpu', dtype: model.dtype, worker: sharedWorker() }) as unknown as LanguageModelV4;
  }
  const { browserAI, doesBrowserSupportBrowserAI } = await import('@browser-ai/core');
  if (!doesBrowserSupportBrowserAI()) throw new Error(UNSUPPORTED);
  return browserAI() as unknown as LanguageModelV4;
}

// Built once per model id; a failed load is dropped so the next call tries again.
const loaded = new Map<string, Promise<LanguageModelV4>>();

const getLoaded = (modelId: string): Promise<LanguageModelV4> => {
  let model = loaded.get(modelId);
  if (!model) {
    model = loadModel(modelId);
    loaded.set(modelId, model);
    model.catch(() => loaded.delete(modelId));
  }
  return model;
};

/** Lazy model: loads the runtime and weights on the first doGenerate or doStream, never on construction. */
export function makeOnDeviceModel(modelId: string): LanguageModelV4 {
  return {
    specificationVersion: 'v4',
    provider: 'ondevice',
    modelId,
    supportedUrls: {},
    doGenerate: async (options) => (await getLoaded(modelId)).doGenerate(options),
    doStream: async (options) => (await getLoaded(modelId)).doStream(options),
  };
}
