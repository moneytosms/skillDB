import type { LanguageModelV4, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { getModel } from './providers';
import type { Task } from './routing';
import { runTask } from './tasks';
import { recordKeyUsage, recordUsage } from './usage';

const tokens = (n: { total?: number } | number | undefined) => (typeof n === 'number' ? n : n?.total);

/**
 * An AI SDK model that resolves the task's route on every call, so agents and useChat
 * get the same key rotation and model fallback as runTask. Rotation only covers errors
 * raised before the stream starts (HTTP 4xx/5xx); a mid-stream failure surfaces as an error part.
 */
export function taskModel(task: Task): LanguageModelV4 {
  return {
    specificationVersion: 'v4',
    provider: 'skilldb',
    modelId: task,
    supportedUrls: {},
    doGenerate: (options) =>
      runTask(task, async ({ provider, model, apiKey, keyId, baseURL, temperature, maxTokens, budget }) => {
        const inner = getModel(provider, model, apiKey, baseURL) as LanguageModelV4;
        const result = await inner.doGenerate({ ...options, temperature: options.temperature ?? temperature, maxOutputTokens: options.maxOutputTokens ?? maxTokens });
        const usage = { inputTokens: tokens(result.usage.inputTokens), outputTokens: tokens(result.usage.outputTokens) };
        recordUsage(provider, model, usage);
        recordKeyUsage(keyId, usage, budget);
        return result;
      }),
    doStream: (options) =>
      runTask(task, async ({ provider, model, apiKey, keyId, baseURL, temperature, maxTokens, budget }) => {
        const inner = getModel(provider, model, apiKey, baseURL) as LanguageModelV4;
        const result = await inner.doStream({ ...options, temperature: options.temperature ?? temperature, maxOutputTokens: options.maxOutputTokens ?? maxTokens });
        const stream = result.stream.pipeThrough(
          new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
            transform(part, controller) {
              if (part.type === 'finish') {
                const usage = { inputTokens: tokens(part.usage.inputTokens), outputTokens: tokens(part.usage.outputTokens) };
                recordUsage(provider, model, usage);
                recordKeyUsage(keyId, usage, budget);
              }
              controller.enqueue(part);
            },
          }),
        );
        return { ...result, stream };
      }),
  };
}
