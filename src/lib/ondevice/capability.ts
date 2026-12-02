import type { OnDeviceModel } from './models';

export type PromptApiStatus = 'unavailable' | 'downloadable' | 'downloading' | 'available' | 'unsupported';

export type CapabilityReport = {
  webgpu: { supported: boolean; adapter?: string; shaderF16: boolean; maxBufferSizeMB?: number };
  deviceMemoryGB?: number;
  storage: { quotaMB?: number; usageMB?: number; freeMB?: number };
  promptApi: PromptApiStatus;
};

export type Rating = { level: 'green' | 'amber' | 'red'; reasons: string[] };

const MB = 1024 * 1024;
const PROMPT_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

type GpuAdapterLike = {
  info?: { description?: string; device?: string; architecture?: string; vendor?: string };
  features?: { has(name: string): boolean };
  limits?: { maxBufferSize?: number };
};
type GpuLike = { requestAdapter(): Promise<GpuAdapterLike | null> };
type LanguageModelLike = { availability(options: typeof PROMPT_OPTIONS): Promise<unknown> };

const PROMPT_STATUSES: PromptApiStatus[] = ['unavailable', 'downloadable', 'downloading', 'available'];

/** Chrome Prompt API status. Never throws: 'unsupported' when the API is missing, 'unavailable' when the call fails. */
export async function promptApiAvailability(): Promise<PromptApiStatus> {
  if (!('LanguageModel' in globalThis)) return 'unsupported';
  try {
    const lm = (globalThis as unknown as { LanguageModel: LanguageModelLike }).LanguageModel;
    const status = await lm.availability(PROMPT_OPTIONS);
    return PROMPT_STATUSES.find((s) => s === status) ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Reads what this browser can run. Never throws; anything unknown stays undefined. */
export async function checkCapability(): Promise<CapabilityReport> {
  const report: CapabilityReport = { webgpu: { supported: false, shaderF16: false }, storage: {}, promptApi: 'unsupported' };

  try {
    const gpu = (navigator as unknown as { gpu?: GpuLike }).gpu;
    const adapter = gpu ? await gpu.requestAdapter() : null;
    if (adapter) {
      const info = adapter.info;
      const maxBuffer = adapter.limits?.maxBufferSize;
      report.webgpu = {
        supported: true,
        adapter: info?.description || info?.device || info?.architecture || info?.vendor || undefined,
        shaderF16: adapter.features?.has('shader-f16') ?? false,
        maxBufferSizeMB: maxBuffer !== undefined ? Math.round(maxBuffer / MB) : undefined,
      };
    }
  } catch {
    // WebGPU stays unsupported.
  }

  try {
    const memory = (navigator as unknown as { deviceMemory?: unknown }).deviceMemory;
    if (typeof memory === 'number') report.deviceMemoryGB = memory;
  } catch {
    // Not reported.
  }

  try {
    const estimate = await navigator.storage?.estimate?.();
    const quota = estimate?.quota;
    const usage = estimate?.usage;
    report.storage = {
      quotaMB: quota !== undefined ? Math.round(quota / MB) : undefined,
      usageMB: usage !== undefined ? Math.round(usage / MB) : undefined,
      freeMB: quota !== undefined && usage !== undefined ? Math.max(0, Math.round((quota - usage) / MB)) : undefined,
    };
  } catch {
    // Storage unknown.
  }

  report.promptApi = await promptApiAvailability();
  return report;
}

/** Pure: how well a model is expected to run on this browser and device. */
export function rateModel(model: OnDeviceModel, r: CapabilityReport): Rating {
  if (model.runtime === 'transformers') {
    if (!r.webgpu.supported) return { level: 'red', reasons: ['WebGPU is not available in this browser'] };
    const reasons: string[] = [];
    if (r.deviceMemoryGB !== undefined && r.deviceMemoryGB < 4) {
      reasons.push(`Device memory is ${r.deviceMemoryGB} GB; 4 GB or more is recommended`);
    }
    if (r.webgpu.maxBufferSizeMB !== undefined && r.webgpu.maxBufferSizeMB < 1024) {
      reasons.push(`The GPU allows buffers of only ${r.webgpu.maxBufferSizeMB} MB; 1024 MB is needed`);
    }
    if (model.sizeMB !== undefined && r.storage.freeMB !== undefined && r.storage.freeMB < model.sizeMB * 3) {
      reasons.push(`Only ${r.storage.freeMB} MB of free storage; ${model.sizeMB * 3} MB is recommended`);
    }
    return reasons.length ? { level: 'amber', reasons } : { level: 'green', reasons: [] };
  }

  if (r.promptApi === 'unsupported') return { level: 'red', reasons: ['The Prompt API is not available in this browser'] };
  if (r.promptApi === 'unavailable') return { level: 'red', reasons: ['Chrome reports the built-in model is unavailable on this device'] };
  if (r.storage.freeMB !== undefined && r.storage.freeMB < 22000) return { level: 'amber', reasons: ['Chrome wants about 22 GB free'] };
  return { level: 'green', reasons: [] };
}
