import type { Task } from '../ai/routing';
import thresholds from './thresholds.json';

export type OnDeviceRuntime = 'transformers' | 'prompt-api';

export type OnDeviceModel = {
  /** Used as the model id of the `ondevice` provider. */
  id: string;
  label: string;
  runtime: OnDeviceRuntime;
  /** Hugging Face repo (transformers runtime). */
  repo?: string;
  dtype?: 'q1';
  /** Download size; undefined when the browser manages it (Prompt API). */
  sizeMB?: number;
  note: string;
};

export const ONDEVICE_MODELS: OnDeviceModel[] = [
  {
    id: 'bonsai-1.7b',
    label: 'Bonsai 1.7B (1-bit)',
    runtime: 'transformers',
    repo: 'onnx-community/Bonsai-1.7B-ONNX',
    dtype: 'q1',
    sizeMB: 291,
    note: 'Runs in your browser on WebGPU. Apache-2.0. Weights come from Hugging Face.',
  },
  {
    id: 'gemini-nano',
    label: 'Gemini Nano (Chrome)',
    runtime: 'prompt-api',
    note: 'Built into desktop Chrome 148+. Chrome manages the download (about 22 GB free disk needed).',
  },
];

export const onDeviceModel = (id: string) => ONDEVICE_MODELS.find((m) => m.id === id);

/** Per-model task enablement, decided by the eval in docs/ondevice-eval.md. Missing = disabled. */
export const THRESHOLDS = thresholds as Partial<Record<string, Partial<Record<Task, boolean>>>>;

export const isTaskEnabled = (modelId: string, task: Task): boolean => THRESHOLDS[modelId]?.[task] === true;
