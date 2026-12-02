import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGroq } from '@ai-sdk/groq';
import { createMistral } from '@ai-sdk/mistral';
import { createCerebras } from '@ai-sdk/cerebras';
import { createDeepSeek } from '@ai-sdk/deepseek';
import { createXai } from '@ai-sdk/xai';
import { createTogetherAI } from '@ai-sdk/togetherai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import type { LanguageModelV4 } from '@ai-sdk/provider';

// No static relative imports here: scripts/cors-check.mjs loads this file straight into Node.
// Dynamic imports are fine: Node only resolves them when called, and cors-check never calls make.

export class CorsBlockedError extends Error {
  name = 'CorsBlockedError';
}

// A browser fetch to a server without CORS headers (or not running) only surfaces as a bare TypeError.
export const corsAwareFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
    const url = input instanceof Request ? input.url : String(input);
    throw new CorsBlockedError(`Could not reach ${new URL(url).origin}: it blocked this site (CORS) or is not running.`, { cause: err });
  }
};

// Loads the on-device runtime on the first call, so building the model (and the initial bundle) stays free of it.
const lazyOnDevice = (modelId: string): LanguageModelV4 => {
  const load = async () => (await import('../ondevice/provider')).makeOnDeviceModel(modelId);
  return {
    specificationVersion: 'v4',
    provider: 'ondevice',
    modelId,
    supportedUrls: {},
    doGenerate: async (options) => (await load()).doGenerate(options),
    doStream: async (options) => (await load()).doStream(options),
  };
};

export type ProviderDef = {
  name: string;
  baseURL: string;
  keyUrl?: string;
  docsUrl: string;
  freeTier?: string;
  setupSteps: string[]; // `{origin}` is replaced with this site's origin
  keyOptional?: boolean; // local servers run without a key
  editableBaseURL?: boolean;
  authHeaders?: (key: string) => Record<string, string>; // for the model-list call; default Bearer
  make: (key: string, baseURL: string) => (modelId: string) => LanguageModel;
};

const compatible = (name: string) => (key: string, baseURL: string) =>
  createOpenAICompatible({ name, baseURL, apiKey: key || undefined, fetch: corsAwareFetch });

export const PROVIDERS = {
  gemini: {
    name: 'Google Gemini',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta',
    keyUrl: 'https://aistudio.google.com/apikey',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    freeTier: 'Free tier with daily limits.',
    setupSteps: ['Sign in to Google AI Studio.', 'Click "Create API key".', 'Paste the key below.'],
    authHeaders: (key) => ({ 'x-goog-api-key': key }),
    make: (apiKey) => createGoogleGenerativeAI({ apiKey }),
  },
  openai: {
    name: 'OpenAI',
    baseURL: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    docsUrl: 'https://platform.openai.com/docs',
    setupSteps: ['Sign in to the OpenAI platform and add billing.', 'Create a secret key.', 'Paste the key below.'],
    make: (apiKey) => createOpenAI({ apiKey }),
  },
  anthropic: {
    name: 'Anthropic',
    baseURL: 'https://api.anthropic.com/v1',
    keyUrl: 'https://platform.claude.com/settings/keys',
    docsUrl: 'https://platform.claude.com/docs',
    setupSteps: ['Sign in to the Claude platform and add credits.', 'Create an API key.', 'Paste the key below.'],
    authHeaders: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }),
    // The SDK does not add this header itself; without it the browser call fails CORS.
    make: (apiKey) => createAnthropic({ apiKey, headers: { 'anthropic-dangerous-direct-browser-access': 'true' } }),
  },
  groq: {
    name: 'Groq',
    baseURL: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    docsUrl: 'https://console.groq.com/docs',
    freeTier: 'Free tier with per-minute limits.',
    setupSteps: ['Sign in to the Groq console.', 'Create an API key.', 'Paste the key below.'],
    make: (apiKey) => createGroq({ apiKey }),
  },
  openrouter: {
    name: 'OpenRouter',
    baseURL: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/settings/keys',
    docsUrl: 'https://openrouter.ai/docs',
    freeTier: 'Models ending in ":free" cost nothing, with low daily limits.',
    setupSteps: ['Sign in to OpenRouter.', 'Create a key (credit limit optional).', 'Paste the key below.'],
    make: compatible('openrouter'),
  },
  mistral: {
    name: 'Mistral',
    baseURL: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    docsUrl: 'https://docs.mistral.ai',
    freeTier: 'Free "Experiment" plan; Mistral may train on its data.',
    setupSteps: ['Sign in to the Mistral console and pick a plan.', 'Create an API key.', 'Paste the key below.'],
    make: (apiKey) => createMistral({ apiKey }),
  },
  cerebras: {
    name: 'Cerebras',
    baseURL: 'https://api.cerebras.ai/v1',
    keyUrl: 'https://cloud.cerebras.ai',
    docsUrl: 'https://inference-docs.cerebras.ai',
    freeTier: 'Free tier available.',
    setupSteps: ['Sign in to Cerebras Cloud.', 'Open API Keys and create one.', 'Paste the key below.'],
    make: (apiKey) => createCerebras({ apiKey }),
  },
  deepseek: {
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    docsUrl: 'https://api-docs.deepseek.com',
    setupSteps: ['Sign in to the DeepSeek platform and top up.', 'Create an API key.', 'Paste the key below.'],
    make: (apiKey) => createDeepSeek({ apiKey }),
  },
  xai: {
    name: 'xAI',
    baseURL: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai',
    docsUrl: 'https://docs.x.ai',
    setupSteps: ['Sign in to the xAI console.', 'Create an API key.', 'Paste the key below.'],
    make: (apiKey) => createXai({ apiKey }),
  },
  together: {
    name: 'Together AI',
    baseURL: 'https://api.together.xyz/v1',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    docsUrl: 'https://docs.together.ai',
    setupSteps: ['Sign in to Together AI.', 'Copy your API key from settings.', 'Paste the key below.'],
    make: (apiKey) => createTogetherAI({ apiKey }),
  },
  custom: {
    name: 'Custom endpoint',
    baseURL: '',
    docsUrl: 'https://ai-sdk.dev/providers/openai-compatible-providers',
    setupSteps: [
      'Enter the base URL of any OpenAI-compatible server, ending in /v1.',
      'The server must allow requests from {origin} (CORS).',
      'Add its key below if it needs one, then test the connection.',
    ],
    keyOptional: true,
    editableBaseURL: true,
    make: compatible('custom'),
  },
  ollama: {
    name: 'Ollama (local)',
    baseURL: 'http://localhost:11434/v1',
    docsUrl: 'https://ollama.com/download',
    freeTier: 'Free, runs on your machine.',
    setupSteps: [
      'Install Ollama and pull a model, e.g. `ollama pull llama3.2`.',
      'Allow this site, then restart Ollama: `OLLAMA_ORIGINS={origin} ollama serve`',
      'Test the connection. In Chrome, click Allow when asked about local network access.',
    ],
    keyOptional: true,
    editableBaseURL: true,
    make: compatible('ollama'),
  },
  lmstudio: {
    name: 'LM Studio (local)',
    baseURL: 'http://localhost:1234/v1',
    docsUrl: 'https://lmstudio.ai/docs/app/api',
    freeTier: 'Free, runs on your machine.',
    setupSteps: [
      'Install LM Studio and download a model.',
      'Developer tab: start the server and turn on "Enable CORS".',
      'Test the connection. In Chrome, click Allow when asked about local network access.',
    ],
    keyOptional: true,
    editableBaseURL: true,
    make: compatible('lmstudio'),
  },
  ondevice: {
    name: 'On-device (Beta)',
    baseURL: 'on-device', // placeholder: models run in this browser, there is no server
    docsUrl: 'https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX',
    setupSteps: [
      'Open Settings > On-device and download a model. You confirm the size first.',
      'Turn on the tasks it may handle. A model stays off until it passes the eval for that task.',
      'Needs WebGPU (or Chrome 148+ for Gemini Nano).',
    ],
    keyOptional: true,
    editableBaseURL: false,
    make: () => lazyOnDevice,
  },
} satisfies Record<string, ProviderDef>;

export type ProviderId = keyof typeof PROVIDERS;
export type ProviderName = ProviderId;

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export const providerDef = (id: ProviderId): ProviderDef => PROVIDERS[id];

export function getModel(provider: ProviderId, modelId: string, apiKey: string, baseURL?: string): LanguageModel {
  const def: ProviderDef | undefined = PROVIDERS[provider];
  if (!def) throw new Error(`Unknown AI provider: ${String(provider)}`);
  return def.make(apiKey, baseURL || def.baseURL)(modelId);
}

/** Lists model ids from an OpenAI-compatible `/models` endpoint; also the connection test for local and custom servers. */
export async function probeEndpoint(baseURL: string, key?: string, headers?: Record<string, string>): Promise<string[]> {
  const res = await corsAwareFetch(`${baseURL.replace(/\/+$/, '')}/models`, {
    headers: headers ?? (key ? { Authorization: `Bearer ${key}` } : {}),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(`The server answered HTTP ${res.status}. ${detail}`.trim()), { status: res.status });
  }
  // OpenAI-style `{ data: [{ id }] }`; Gemini returns `{ models: [{ name }] }`.
  const body = (await res.json()) as { data?: { id: string }[]; models?: { name: string }[] };
  return body.data?.map((m) => m.id) ?? body.models?.map((m) => m.name) ?? [];
}

/** Test key: lists models with this key only (never user data). */
export async function testKey(id: ProviderId, key: string, baseURL?: string): Promise<{ count: number; ms: number; models: string[] }> {
  const def: ProviderDef = PROVIDERS[id];
  const started = performance.now();
  const models = await probeEndpoint(baseURL || def.baseURL, key, key ? def.authHeaders?.(key) : undefined);
  return { count: models.length, ms: Math.round(performance.now() - started), models };
}

const KEY_PREFIXES: [string, ProviderId | 'nvidia'][] = [
  ['sk-ant-', 'anthropic'],
  ['sk-or-', 'openrouter'],
  ['gsk_', 'groq'],
  ['AIza', 'gemini'],
  ['nvapi-', 'nvidia'],
  ['xai-', 'xai'],
];

/** Provider for an unambiguous key prefix; `null` when unknown or a bare `sk-` (OpenAI, DeepSeek and others share it). */
export function detectProvider(key: string): ProviderId | 'nvidia' | null {
  const k = key.trim();
  return KEY_PREFIXES.find(([prefix]) => k.startsWith(prefix))?.[1] ?? null;
}

/** Chrome 142+ gates localhost behind a permission; names changed in 145, older one kept as alias. */
export async function localNetworkPermission(): Promise<PermissionState | 'unsupported'> {
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      return (await navigator.permissions.query({ name } as unknown as PermissionDescriptor)).state;
    } catch {
      // name not known to this browser, try the next
    }
  }
  return 'unsupported';
}
