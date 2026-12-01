import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGroq } from '@ai-sdk/groq';
import type { LanguageModel } from 'ai';
import type { AppPreferences } from '../../store/useStore';

export type ProviderName = AppPreferences['aiProvider'];

export function getModel(provider: ProviderName, modelId: string, apiKey: string): LanguageModel {
  switch (provider) {
    case 'gemini':
      return createGoogleGenerativeAI({ apiKey })(modelId);
    case 'openai':
      return createOpenAI({ apiKey })(modelId);
    case 'anthropic':
      return createAnthropic({
        apiKey,
        headers: { 'anthropic-dangerous-direct-browser-access': 'true' },
      })(modelId);
    case 'groq':
      return createGroq({ apiKey })(modelId);
    default:
      throw new Error(`Unknown AI provider: ${String(provider)}`);
  }
}
