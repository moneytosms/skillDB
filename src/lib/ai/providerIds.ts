// Provider ids and display names, kept free of the @ai-sdk factories so the entry bundle can import them.
// src/lib/ai/providerIds.test.ts pins these against PROVIDERS in providers.ts.

export const PROVIDER_IDS = [
  'gemini',
  'openai',
  'anthropic',
  'groq',
  'openrouter',
  'mistral',
  'cerebras',
  'deepseek',
  'xai',
  'together',
  'custom',
  'ollama',
  'lmstudio',
  'ondevice',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  mistral: 'Mistral',
  cerebras: 'Cerebras',
  deepseek: 'DeepSeek',
  xai: 'xAI',
  together: 'Together AI',
  custom: 'Custom endpoint',
  ollama: 'Ollama (local)',
  lmstudio: 'LM Studio (local)',
  ondevice: 'On-device (Beta)',
};

/** The routing and catalog flags of PROVIDERS, copied as literals so the entry bundle never loads the AI SDK. */
export const PROVIDER_FLAGS: Record<ProviderId, { baseURL: string; keyOptional?: boolean }> = {
  gemini: { baseURL: 'https://generativelanguage.googleapis.com/v1beta' },
  openai: { baseURL: 'https://api.openai.com/v1' },
  anthropic: { baseURL: 'https://api.anthropic.com/v1' },
  groq: { baseURL: 'https://api.groq.com/openai/v1' },
  openrouter: { baseURL: 'https://openrouter.ai/api/v1' },
  mistral: { baseURL: 'https://api.mistral.ai/v1' },
  cerebras: { baseURL: 'https://api.cerebras.ai/v1' },
  deepseek: { baseURL: 'https://api.deepseek.com' },
  xai: { baseURL: 'https://api.x.ai/v1' },
  together: { baseURL: 'https://api.together.xyz/v1' },
  custom: { baseURL: '', keyOptional: true },
  ollama: { baseURL: 'http://localhost:11434/v1', keyOptional: true },
  lmstudio: { baseURL: 'http://localhost:1234/v1', keyOptional: true },
  ondevice: { baseURL: 'on-device', keyOptional: true },
};
