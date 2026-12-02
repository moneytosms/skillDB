import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkCapability, promptApiAvailability, rateModel, type CapabilityReport } from './capability';
import { onDeviceModel } from './models';

const bonsai = onDeviceModel('bonsai-1.7b')!;
const nano = onDeviceModel('gemini-nano')!;

const good = (over: Partial<CapabilityReport> = {}): CapabilityReport => ({
  webgpu: { supported: true, adapter: 'Test GPU', shaderF16: true, maxBufferSizeMB: 2048 },
  deviceMemoryGB: 8,
  storage: { quotaMB: 100000, usageMB: 1000, freeMB: 50000 },
  promptApi: 'available',
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rateModel (transformers runtime)', () => {
  it('is red without WebGPU', () => {
    const r = rateModel(bonsai, good({ webgpu: { supported: false, shaderF16: false } }));
    expect(r.level).toBe('red');
    expect(r.reasons).toEqual(['WebGPU is not available in this browser']);
  });

  it('is green with WebGPU, enough memory, buffers and storage', () => {
    expect(rateModel(bonsai, good())).toEqual({ level: 'green', reasons: [] });
  });

  it('is amber under 4 GB of device memory', () => {
    const r = rateModel(bonsai, good({ deviceMemoryGB: 2 }));
    expect(r.level).toBe('amber');
    expect(r.reasons).toHaveLength(1);
    expect(r.reasons[0]).toContain('2 GB');
  });

  it('is green when device memory is not reported', () => {
    expect(rateModel(bonsai, good({ deviceMemoryGB: undefined })).level).toBe('green');
  });

  it('is amber when the max buffer size is under 1024 MB', () => {
    const r = rateModel(bonsai, good({ webgpu: { supported: true, shaderF16: false, maxBufferSizeMB: 512 } }));
    expect(r.level).toBe('amber');
    expect(r.reasons[0]).toContain('512 MB');
  });

  it('is green when the max buffer size is unknown', () => {
    expect(rateModel(bonsai, good({ webgpu: { supported: true, shaderF16: false } })).level).toBe('green');
  });

  it('is amber when free storage is under three times the model size', () => {
    const r = rateModel(bonsai, good({ storage: { freeMB: 800 } }));
    expect(r.level).toBe('amber');
    expect(r.reasons[0]).toContain('800 MB');
    expect(r.reasons[0]).toContain(`${291 * 3} MB`);
  });

  it('is green at exactly three times the model size', () => {
    expect(rateModel(bonsai, good({ storage: { freeMB: 291 * 3 } })).level).toBe('green');
  });

  it('is green when free storage is unknown', () => {
    expect(rateModel(bonsai, good({ storage: {} })).level).toBe('green');
  });

  it('collects every amber reason', () => {
    const r = rateModel(bonsai, good({ deviceMemoryGB: 2, webgpu: { supported: true, shaderF16: false, maxBufferSizeMB: 256 }, storage: { freeMB: 10 } }));
    expect(r.level).toBe('amber');
    expect(r.reasons).toHaveLength(3);
  });
});

describe('rateModel (prompt-api runtime)', () => {
  it('is red when the Prompt API is unsupported', () => {
    const r = rateModel(nano, good({ promptApi: 'unsupported' }));
    expect(r.level).toBe('red');
    expect(r.reasons).toEqual(['The Prompt API is not available in this browser']);
  });

  it('is red when Chrome reports the model unavailable', () => {
    const r = rateModel(nano, good({ promptApi: 'unavailable' }));
    expect(r.level).toBe('red');
    expect(r.reasons).toHaveLength(1);
  });

  it('is amber under 22 GB free', () => {
    expect(rateModel(nano, good({ storage: { freeMB: 21999 } }))).toEqual({ level: 'amber', reasons: ['Chrome wants about 22 GB free'] });
  });

  it('is green at 22 GB free or more', () => {
    expect(rateModel(nano, good({ storage: { freeMB: 22000 } })).level).toBe('green');
  });

  it('is green when free storage is unknown', () => {
    expect(rateModel(nano, good({ storage: {} })).level).toBe('green');
  });

  it('is green for downloadable and downloading states', () => {
    expect(rateModel(nano, good({ promptApi: 'downloadable' })).level).toBe('green');
    expect(rateModel(nano, good({ promptApi: 'downloading' })).level).toBe('green');
  });

  it('ignores WebGPU for the prompt-api runtime', () => {
    expect(rateModel(nano, good({ webgpu: { supported: false, shaderF16: false } })).level).toBe('green');
  });
});

describe('checkCapability', () => {
  it('reports no WebGPU and no Prompt API without throwing', async () => {
    vi.stubGlobal('navigator', { gpu: undefined });
    const r = await checkCapability();
    expect(r.webgpu).toEqual({ supported: false, shaderF16: false });
    expect(r.promptApi).toBe('unsupported');
    expect(r.storage).toEqual({});
    expect(rateModel(bonsai, r).level).toBe('red');
  });

  it('never throws when storage and WebGPU calls fail', async () => {
    vi.stubGlobal('navigator', {
      gpu: { requestAdapter: () => Promise.reject(new Error('boom')) },
      storage: { estimate: () => Promise.reject(new Error('nope')) },
    });
    vi.stubGlobal('LanguageModel', { availability: () => Promise.reject(new Error('nope')) });
    const r = await checkCapability();
    expect(r.webgpu.supported).toBe(false);
    expect(r.storage).toEqual({});
    expect(r.promptApi).toBe('unavailable');
  });

  it('reads the adapter, memory and storage', async () => {
    const GB = 1024 * 1024 * 1024;
    vi.stubGlobal('navigator', {
      gpu: {
        requestAdapter: async () => ({
          info: { description: 'Apple M2' },
          features: new Set(['shader-f16']),
          limits: { maxBufferSize: 2 * GB },
        }),
      },
      deviceMemory: 8,
      storage: { estimate: async () => ({ quota: 100 * GB, usage: 40 * GB }) },
    });
    const r = await checkCapability();
    expect(r.webgpu).toEqual({ supported: true, adapter: 'Apple M2', shaderF16: true, maxBufferSizeMB: 2048 });
    expect(r.deviceMemoryGB).toBe(8);
    expect(r.storage).toEqual({ quotaMB: 102400, usageMB: 40960, freeMB: 61440 });
  });

  it('reports a null adapter as no WebGPU', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } });
    expect((await checkCapability()).webgpu.supported).toBe(false);
  });

  it('maps the Prompt API availability', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('LanguageModel', { availability: vi.fn(async () => 'downloadable') });
    expect((await checkCapability()).promptApi).toBe('downloadable');
  });
});

describe('promptApiAvailability', () => {
  it('passes the en text options', async () => {
    const availability = vi.fn(async () => 'available');
    vi.stubGlobal('LanguageModel', { availability });
    expect(await promptApiAvailability()).toBe('available');
    expect(availability).toHaveBeenCalledWith({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
  });

  it('treats an unknown status as unavailable', async () => {
    vi.stubGlobal('LanguageModel', { availability: async () => 'weird' });
    expect(await promptApiAvailability()).toBe('unavailable');
  });
});
