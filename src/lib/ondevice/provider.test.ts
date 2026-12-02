import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeOnDeviceModel } from './provider';

vi.mock('@browser-ai/transformers-js', () => ({ transformersJS: vi.fn(), doesBrowserSupportTransformersJS: () => false }));
vi.mock('@browser-ai/core', () => ({ browserAI: vi.fn(), doesBrowserSupportBrowserAI: () => false }));

afterEach(() => vi.unstubAllGlobals());

describe('makeOnDeviceModel', () => {
  it('builds a v4 model without loading the runtime or a worker', () => {
    const Worker = vi.fn();
    vi.stubGlobal('Worker', Worker);
    expect(makeOnDeviceModel('bonsai-1.7b')).toMatchObject({ specificationVersion: 'v4', provider: 'ondevice', modelId: 'bonsai-1.7b' });
    expect(Worker).not.toHaveBeenCalled();
  });

  it('reports missing WebGPU only when a generation starts', async () => {
    const model = makeOnDeviceModel('bonsai-1.7b');
    await expect(model.doGenerate({} as never)).rejects.toThrow('On-device models need WebGPU');
  });

  it('rejects an unknown model id on use', async () => {
    await expect(makeOnDeviceModel('nope').doStream({} as never)).rejects.toThrow('Unknown on-device model');
  });
});
