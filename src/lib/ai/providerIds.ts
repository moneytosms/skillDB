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
