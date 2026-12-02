# On-device eval

Run date 2026-12-02. Harness: `src/lib/ondevice/eval` (dev page `/ondevice-eval`). Task: structured profile extraction from resume text, 5 fixture resumes (`src/lib/parse/fixtures/profiles.ts` rendered to plain text; the source profile is the ground truth). One retry on invalid output, temperature 0, max 2048 output tokens.

Environment: Chrome 158 on Linux, NVIDIA GeForce RTX 4060 Laptop (Lovelace, shader-f16 yes, maxBufferSize 4 GB), 16 GB RAM, WebGPU via transformers.js 4.3.2 (`@browser-ai/transformers-js` 3.x) in a Web Worker.

## Spike result: Bonsai 1.7B q1 works

`onnx-community/Bonsai-1.7B-ONNX` with `device: 'webgpu', dtype: 'q1'` loads and generates. `q1` is a valid dtype in transformers.js 4.3.2 (confirmed in the shipped package). Download is about 291 MB (`model_q1.onnx_data`). No `fp16`, `q4f16` or `q1f16` files exist in that repo, so `q1` is the only usable dtype.

| Metric | Value |
|---|---|
| Load time, first run (includes the 291 MB download) | 92.6 s |
| Warm load time | not measured |
| Generation speed (median) | 22.7 tokens/s |
| Valid JSON | 5 of 5 (100%) |
| Passes the extraction schema | 2 of 5 (40%) |
| Mean field accuracy | 0.40 |

| Case | Valid JSON | Schema valid | Accuracy | Output tokens | Time |
|---|---|---|---|---|---|
| standard | yes | no | 0 | 972 | 45.6 s |
| modern | yes | no | 0 | 986 | 43.3 s |
| executive | yes | no | 0 | 1431 | 57.0 s |
| compact | yes | yes | 1.00 | 590 | 24.9 s |
| red-accent | yes | yes | 1.00 | 505 | 22.2 s |

Cases that fail the schema score 0 even when most of their content is right. In all three failures the JSON was complete and mostly correct but broke a required field (for example no `personalInfo.summary`). So 0.40 is a lower bound for the accuracy on usable content.

What went wrong, from the raw outputs:
- Invented values: placeholder links (`https://leetcode.com`, `https://github.com/...`), "Unknown" for a location or GPA, `current: true` on every past role.
- Structure errors: a duplicated role with an empty company (red-accent), and projects invented from bullet text (executive).
- A mock "miscellaneous" entry filled with `"type": "string"`.

Scoring blind spot: email and phone comparison strips punctuation, so a dropped dot in an email would not be caught.

## Thresholds

A task is enabled for a model only when it clears the bar below. The result is stored in `src/lib/ondevice/thresholds.json`.

| Task | Rule | Bonsai 1.7B q1 | Gemini Nano |
|---|---|---|---|
| extract (profile import) | schema-valid rate at least 90% and mean accuracy at least 0.80 | off (40% and 0.40) | not evaluated, off |
| chat | model loads and median speed at least 5 tokens/s | on (22.7 tokens/s) | not evaluated, off |
| rewrite | model loads and median speed at least 5 tokens/s | on (22.7 tokens/s) | not evaluated, off |

Chat and rewrite are gated on speed and loading only. This eval did not measure their answer quality, and the fabrication seen above is a warning: treat both as beta. Import keeps using the local deterministic parser, with optional cloud AI.

## Not covered

- Gemini Nano: not run. The Prompt API needs about 22 GB free disk and a user-gesture download. Run it from `/ondevice-eval` ("Run Gemini Nano") on a machine that has it, then update the table and `thresholds.json`.
- Bonsai 4B and 8B: not run, no file sizes verified.
- WebLLM (Qwen3, Gemma 3): out of scope this phase.
- Warm-start load time, memory use during generation, and mobile or integrated GPUs.
