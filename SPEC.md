# skillDB v2 Spec

Status: draft v3, 2026-12-01. Plan only, nothing built. v3 = all "(verify)" items checked, see §20 Verification log and §21 Known problems.
Research: 5 research agents + direct CORS/HF API checks run 2026-12-01. "(verify)" = not confirmed from a primary source.

---

## 0. Locked decisions

| # | Decision | Why |
|---|---|---|
| D1 | **100% client-side static SPA on Vercel Hobby (free).** No server code, no Vercel Functions, no DB. Delete `server.ts` + Express. | User constraint. Hobby = free, non-commercial only (confirmed, fair-use docs; see P15). |
| D2 | **Local-only data** in IndexedDB (Dexie). Device moves = export/import. | No auth, no liability, privacy pitch. |
| D3 | **Typst (typst.ts WASM) renders PDFs.** `.tex` export + "Open in Overleaf" kept for LaTeX users. No BusyTeX. | BusyTeX is AGPL-3.0 and 90-400 MB data. typst.ts Apache-2.0, ~12 MB, ms compiles. |
| D4 | **Browser-direct provider calls only.** Custom OpenAI-compatible URLs also browser-direct; clear CORS error when blocked. | No proxy = no open-proxy abuse, fits D1. |
| D5 | **NVIDIA NIM hosted API is not callable directly** (no CORS, verified). Supported via: OpenRouter (hosts many same open models), or user's self-hosted NIM / local proxy entered as custom endpoint. | D1 forbids proxy. |
| D6 | **No framework migration** (no TanStack Start, no Next). Keep Vite + React 19 + react-router 7. Add TanStack Table/Virtual only. | SSR/server fns useless under D1. |
| D7 | **Vercel AI SDK v7 (`ai@7.0.x`) replaces the 4 raw SDKs.** No LiteLLM, no AI Gateway. | LiteLLM = Python server (violates D1). AI Gateway BYOK needs server-side team key + paid credits. |
| D8 | **shadcn/ui + shadcn "AI Elements"** (Oct 2026, replaces Vercel AI SDK Elements, which is deprecated). | Owned source, Tailwind 4, React 19. |
| D9 | **On-device AI = experimental, late phase.** Bonsai 1.7B/4B/8B (transformers.js, WebGPU), Chrome Gemini Nano, WebLLM (Qwen3/Gemma). | Works client-side, weights from HF CDN (0 Vercel bandwidth). |
| D10 | **Univer = later optional grid view** of job tracker, lazy route. Kanban + TanStack Table first. | Heavy, unstable API, XLSX/charts are paid. |
| D11 | **App fully usable with zero AI.** Every AI feature has a deterministic fallback or a disabled state with "add a provider" CTA. | User ask. |

---

## 1. Current state audit (from code, 2026-12-01)

| Area | Now | Problem |
|---|---|---|
| Stack | Vite 6 SPA, React 19, react-router 7, zustand `persist` (localStorage), `server.ts` Express only serves Vite/dist | Express pointless; blocks static deploy. |
| **Secret leak** | `vite.config.ts` `define: 'process.env.GEMINI_API_KEY'` + fallback in `ai.ts` `executeWithRotation` | **If `GEMINI_API_KEY` is set on Vercel, it is inlined into the public JS bundle.** Phase 0 fix. |
| **Export leak** | `Settings.tsx handleExport` writes `{ profile, apiKeys, resumes, preferences }` | API keys exported in plain text, no warning. |
| AI | `src/lib/ai.ts` 692 lines, 4 SDKs, regex `cleanJSON`, key rotation on 429/402/403/quota, no streaming | Fragile JSON, big bundle, stale hardcoded `PROVIDER_MODELS` (gpt-4o, claude-3-x, gemini-1.5). |
| PDF | `react-to-print` / `window.print()` of HTML `ResumeTemplate.tsx` | Not real LaTeX/PDF engine; browser-dependent output. |
| LaTeX | `jsonToLatex` deterministic (6 templates) + LLM raw-LaTeX path; shown as text; Overleaf POST | No compile, no preview, LLM LaTeX can be broken. |
| Chat | `InterviewChat.tsx`, non-streaming, single thread | Basic. |
| Import | `window.confirm` then full overwrite | No validation, no merge, no preview. |
| Settings | One page, `alert()` feedback, light/dark only | No structure. |
| History | Stores tailored JSON only (comment in `History.tsx` admits it) | Can't re-download exact PDF sent. |
| Tests | None | No safety net for migration. |

---

## 2. Architecture

```
Browser (static SPA on Vercel Hobby)
├── UI: React 19 + shadcn/ui + Tailwind 4 + motion
├── State: Dexie (IndexedDB) = source of truth; zustand = UI/session only
├── AI: Vercel AI SDK v7 → provider adapters (browser-direct, user keys)
│     └── on-device (lazy): transformers.js (Bonsai) | WebLLM | Chrome Prompt API
├── Render (lazy, Web Worker): typst.ts → PDF/SVG; jsonToTex → .tex
├── Parse (lazy, Worker): pdf.js text → section parser; mammoth (DOCX); tesseract.js (OCR)
└── Score: deterministic ATS engine (pure TS, unit-tested)
External (no servers of ours): provider APIs, models.dev / OpenRouter catalog, HF CDN (model weights), jsDelivr (typst wasm + fonts)
```

Deploy:
- `vercel.json`: SPA rewrite `/(.*) → /index.html`, long cache headers for `/assets/*`.
- `npm run build` = `vite build` only. Remove `start`, `esbuild server.ts`, `express`, `dotenv`, `tsx`, `form-data`, `tar` (confirmed unused), and stray AI Studio files `main.tar.gz`, `main.tex`, `metadata.json`.
- Heavy assets (typst wasm ~7.6 MB gz, fonts ~4.4 MB) loaded from jsDelivr, not Vercel, to protect Hobby bandwidth (100 GB Fast Data Transfer / 30 days ✓; exceeding = feature blocked until 30 days pass ✓). Fallback: self-host in `/public`.
- Heavy work in Web Workers (typst compile, OCR, parsing, on-device inference) so UI never janks.
- PWA (vite-plugin-pwa): installable, offline app shell.

Folder layout (target):
```
src/
  app/ (routes, layout, providers)
  components/ui/        shadcn primitives
  components/ai/        AI Elements (chat, model selector, prompt input)
  features/{profile,builder,chat,jobs,ats,settings,import-export}/
  lib/ai/               provider registry, catalog, rotation, schemas (zod)
  lib/render/           typst templates, tex export, worker
  lib/parse/            pdf, docx, ocr, section parser
  lib/ats/              scoring engine + tests
  db/                   dexie schema, migrations
```

---

## 3. BYOK + providers

### 3.1 Provider matrix (CORS tested 2026-12-01 via preflight from a vercel.app origin)

| Provider | Base URL | AI SDK adapter | Browser CORS | Model list | Free tier | Get key |
|---|---|---|---|---|---|---|
| OpenAI | `https://api.openai.com/v1` (SDK v7 default hits `/v1/responses`) | `@ai-sdk/openai` 4.x | ✅ | `GET /v1/models` (id only) | No | platform.openai.com/api-keys |
| Anthropic | `https://api.anthropic.com/v1` | `@ai-sdk/anthropic` 4.x + **must pass** `headers: { 'anthropic-dangerous-direct-browser-access': 'true' }` (SDK does not add it; without it even 401s lack CORS, verified) | ✅ with header | `GET /v1/models` (capabilities, max tokens, no price) | No | platform.claude.com/settings/keys |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta` | `@ai-sdk/google` 4.x (native; sends only `content-type, x-goog-api-key`, verified). **Not** the OpenAI-compat endpoint via OpenAI SDK (`x-stainless-*` headers fail preflight) | ✅ | `GET /v1beta/models` | Yes | aistudio.google.com/apikey |
| Groq | `https://api.groq.com/openai/v1` | `@ai-sdk/groq` | ✅ `*` | `GET /openai/v1/models` | Yes | console.groq.com/keys |
| OpenRouter | `https://openrouter.ai/api/v1` | `@openrouter/ai-sdk-provider` 3.1 ✓ | ✅ `*` | `GET /api/v1/models` (pricing, context, modalities, supported_parameters) | `:free` models, 20 RPM, 50/day (<10 credits) or 1000/day | openrouter.ai/settings/keys |
| NVIDIA NIM (hosted) | `https://integrate.api.nvidia.com/v1` | openai-compatible | ❌ **no ACAO header** | n/a from browser | Trial credits | build.nvidia.com |
| Mistral | `https://api.mistral.ai/v1` | `@ai-sdk/mistral` | ✅ `*` (Authorization, Content-Type) | `GET /v1/models` (capabilities) | Experiment plan (may train on data) | console.mistral.ai/api-keys |
| Cerebras | `https://api.cerebras.ai/v1` | `@ai-sdk/cerebras` 3.x | ✅ `*` | `GET /v1/models` | Yes (limits unknown) | cloud.cerebras.ai |
| DeepSeek | `https://api.deepseek.com` | `@ai-sdk/deepseek` 3.x | ✅ | `GET /models` | No (cheap) | platform.deepseek.com/api_keys (curl gets 403 bot wall; check in browser) |
| xAI | `https://api.x.ai/v1` (SDK hits `/v1/responses`) | `@ai-sdk/xai` 5.x | ✅ `*` | `GET /v1/models` | unknown | console.x.ai (curl gets 403 bot wall; check in browser) |
| Together | `https://api.together.xyz/v1` | `@ai-sdk/togetherai` 3.x | ✅ `*` | `GET /v1/models` | unknown | api.together.xyz/settings/api-keys |
| Custom OpenAI-compatible | user URL | `@ai-sdk/openai-compatible` 3.x | depends on server | `GET {base}/models` | - | - |
| Ollama / LM Studio | `http://localhost:11434/v1`, `:1234/v1` | openai-compatible | needs `OLLAMA_ORIGINS=https://<app>` / LM Studio CORS toggle **and** Chrome 142+ Local Network Access permission prompt (user must Allow; UI must explain how to re-enable if denied) | `/v1/models` | Free, local | ollama.com/download, lmstudio.ai |

Key pages HEAD-checked 2026-12-01 (§20). Error responses (401/400) carry CORS headers on every ✅ provider, so the app can read real error messages and tell `invalid` from `cors_blocked`. Every "Get key" URL is a constant in `lib/ai/providers.ts` and checked by a CI link check (HEAD 200/30x) so they don't rot.

### 3.2 Provider definition (one file, data not code)
```ts
type ProviderDef = {
  id: 'openai'|'anthropic'|'google'|'groq'|'openrouter'|'nvidia'|'mistral'|'cerebras'|'deepseek'|'xai'|'together'|'custom'|'ollama'|'lmstudio'|'ondevice';
  name: string; logo: string;
  baseURL: string; browserDirect: boolean;
  keyUrl: string; docsUrl: string; freeTier?: string;
  setupSteps: string[];               // 3-step how-to shown in card
  make: (key: string, baseURL?: string) => LanguageModelProvider; // AI SDK
};
```

### 3.3 Keys
```ts
type ApiKey = {
  id: string; providerId: string; label: string;
  key: string;                      // plain or AES-GCM ciphertext if vault locked
  baseURL?: string;                 // custom / ollama
  enabled: boolean; priority: number;
  status: 'untested'|'ok'|'invalid'|'rate_limited'|'cors_blocked'|'quota';
  lastCheckedAt?: string; lastError?: string;
  usage: { requests: number; inputTokens: number; outputTokens: number; lastUsedAt?: string };
};
```
- **Multiple keys per provider**, labelled, drag to reorder priority, enable/disable each.
- **Rotation policy** per provider: `priority` (default, fall through on 429/quota) or `round-robin`. Keep current logic's error classification (429, 402, 403, quota/balance/credit messages) but move it into `lib/ai/rotation.ts` and unit-test it.
- **Test key**: calls the model list endpoint; shows ✓ + model count + latency, or the exact failure (`invalid`, `cors_blocked` (TypeError on fetch), `rate_limited`). Never sends user data.
- Masked by default, reveal/copy, paste detection: unambiguous prefixes (`sk-ant-` Anthropic, `sk-or-` OpenRouter, `gsk_` Groq, `AIza` Gemini, `nvapi-` NVIDIA, `xai-` xAI) auto-pick provider; bare `sk-` is ambiguous (OpenAI, DeepSeek, others) → ask, or probe `/models` on candidates.
- Usage counters from AI SDK `usage` per call, stored locally. Optional monthly soft budget warning.
- **Optional vault lock**: passphrase → PBKDF2 (WebCrypto, 600k iters) → AES-GCM encrypt keys at rest; unlock per session (kept in memory only). Off by default.
- Banner on Providers page: "Keys stay in this browser and go straight to the provider. Nothing passes through skillDB servers (there are none)."
- NIM card: explains CORS block honestly, offers "Use via OpenRouter" and "Self-hosted NIM / local proxy" (custom endpoint form prefilled with the `/v1` shape).

### 3.4 Model catalog + selection
- Catalog sources, merged and cached in Dexie (TTL 24 h, manual refresh):
  1. `https://models.dev/api.json` (~6.6 MB; per model: cost, context/output limit, modalities, tool_call, structured_output, reasoning, status). CORS `*` ✓, MIT ✓, but `cache-control: max-age=0` so browser won't cache: fetch at most daily, slim to providers in use, store in Dexie.
  2. Live `/models` from each provider with a working key (truth for "what my key can access").
  3. OpenRouter `/api/v1/models` (pricing, context, supported_parameters).
  4. Small curated fallback list shipped in code for offline / failed fetch.
- **Model selector**: shadcn AI Elements "Model Selector" ✓ (two menus: model + thinking effort, placed in Prompt Input's end addon). Extend the model menu into a searchable cmdk list:
  - search, grouped by provider, only providers with a valid key enabled; others greyed with "Add key".
  - badges: free, fast, reasoning, vision, JSON/structured, context size, $/1M in/out.
  - favourites + recent at top.
  - available inline in chat input, builder toolbar, and Cmd+K.
- **Per-task routing** (Settings → Models): `chat`, `tailor`, `extract` (structured), `ats-review`, `rewrite`. Each = model + fallback chain. Defaults pick cheapest model with `structured_output` for `extract`.
- **Structured output**: AI SDK v7 `generateText({ output: Output.object({ schema }) })` (or `generateObject`, still exported) + zod 4. If model lacks structured output → JSON mode + zod parse + 1 repair retry. Kill `cleanJSON`.

### 3.5 AI call path
```
feature → useAI(task) → resolve route (model + fallbacks) → keys by priority
  → streamText / generateObject (AI SDK, browser) → on rotatable error next key → next fallback model
  → usage recorded → UI streams
```
All calls cancellable (AbortController wired to Stop buttons).

---

## 4. On-device AI (experimental, Phase 8)

Verified 2026-12-01 on Hugging Face API:

| Model | Runtime | Download | License |
|---|---|---|---|
| Bonsai 1.7B q1 | transformers.js (WebGPU), `onnx-community/Bonsai-1.7B-ONNX`, dtype `q1` | 292 MB | Apache-2.0 |
| Bonsai 4B q1f16 | same, `onnx-community/Bonsai-4B-ONNX` | 584 MB | Apache-2.0 |
| Bonsai 8B q1f16 | same, `onnx-community/Bonsai-8B-ONNX` | 1.19 GB | Apache-2.0 |
| Gemini Nano | Chrome Prompt API (`LanguageModel`), JSON Schema via `responseConstraint` | browser-managed, needs ~22 GB free disk, desktop Chrome 148+ | Google terms |
| Qwen3 0.6-1.7B / Gemma 3 1B | WebLLM (JSON mode) | 0.7-2 GB | Apache / Gemma terms |

Design:
- Appears as provider `ondevice` in the selector with a "Beta" badge.
- **Capability check first**: `navigator.gpu` + adapter limits, `deviceMemory`, storage estimate (`navigator.storage.estimate()`), Chrome `LanguageModel.availability()`. Show green/amber/red per model before download.
- Download manager UI: size, progress, pause/cancel, delete, cached via Cache Storage / OPFS (`navigator.storage.persist()` requested).
- Inference in a dedicated Worker; exposed as AI SDK custom provider so features don't care where the model runs.
- Tasks allowed on-device: bullet rewrite, summary, chat. Structured extraction allowed only after the eval passes (below); otherwise deterministic parser.
- **Eval gate** (before enabling per task): 5 fixture resumes → JSON validity %, field accuracy vs hand-labelled, tok/s, load time. Store results in `docs/ondevice-eval.md`.
- No COOP/COEP headers by default (WebGPU path doesn't need them). Only if multi-thread WASM CPU fallback is added: `COEP: credentialless` scoped to the on-device route. Untested.
- transformers.js 4.3.2 current; `dtype: 'q1'` support claimed by third parties, confirm in the first spike.
- Reference: `webml-community/bonsai-webgpu` Space (static), `nbardy/bonzai-webgpu` (custom WGSL, ~45 tok/s claim, unverified).

---

## 5. No-AI mode (works with zero keys)

| Feature | Deterministic implementation |
|---|---|
| Profile entry | Guided forms + wizard |
| Import resume | pdf.js → section parser (OpenResume-style); DOCX via mammoth; OCR via tesseract.js |
| Tailoring | BM25/keyword overlap of each bullet/project/skill vs JD → auto-preselect top N, show match % per item, user toggles |
| Resume render | Typst templates from JSON (no LLM) |
| ATS score | Rule engine (§10) |
| Bullet lint | Weak verbs, no metric, passive voice, length, first-person, buzzwords |
| JD analysis | Keyword extraction (skills dictionary + n-grams), required vs preferred by section headers |
| Jobs | Fully deterministic |
| Cover letter | Template with merge fields |

AI-only features (chat, rewrite, semantic match) render a locked state: "Needs a model. Free options: Gemini, Groq, OpenRouter free, or on-device (beta)." with buttons.

---

## 6. UI system + premium feel

### 6.1 Foundation
- shadcn/ui init (Tailwind 4, CSS variables). Replace all ad-hoc hex (`bg-[#FAFAFA] dark:bg-[#141414]` etc).
- Components: Sidebar (collapsible), Command (cmdk), Dialog, Sheet, Drawer (vaul, mobile), Tabs, Sonner toasts, Tooltip, Skeleton, Resizable panels, Data Table, Chart.
- shadcn studio: use free Community blocks (57); Pro ($199 one-time) only if a specific block is worth it. License forbids reselling the source.
- tweakcn (Apache-2.0) to design themes, export CSS vars into `themes/*.css`.
- Icons: lucide only. Font: one sans (e.g. Geist / Inter) + one mono.
- Motion: `motion` (installed but currently unused), 150-250 ms, `prefers-reduced-motion` respected.

### 6.2 Theming
- Modes: System / Light / Dark.
- Presets: 3 curated palettes proposed with rendered previews + hex + rationale before Phase 1 sign-off (no generic gold/navy/indigo/purple gradients). Plus user accent picker.
- Density: comfortable / compact. Radius: 3 steps.
- Theme switch in Settings, header, and Cmd+K. No flash on load (inline script reads stored theme before paint).

### 6.3 Premium checklist
- Cmd+K palette: navigate, new job, tailor for job, switch model, switch theme, export, search vault.
- Keyboard shortcuts for every primary action; `?` shows cheat sheet.
- Optimistic UI + toast with Undo instead of confirm dialogs (except destructive bulk ops → typed confirm).
- Skeletons, never spinners for page loads. Empty states with one CTA.
- Autosave everywhere ("Saved" indicator), no Save buttons on forms.
- Responsive: sidebar → bottom nav on mobile; drawers for editors.
- a11y: focus rings, labels, AA contrast both themes, keyboard DnD in kanban.
- Lighthouse target: Perf ≥ 90 (initial route), a11y ≥ 95. Initial JS ≤ 250 KB gz; everything heavy lazy.

### 6.4 Navigation
`Home (dashboard) · Vault (profile) · Build · Jobs · ATS · Coach (chat) · History · Settings` + Cmd+K.

---

## 7. Chat (Coach)

- shadcn AI Elements (verified names on ui.shadcn.com/docs/ai-elements): **Chat** (thread, built on Message Scroller; replaces old "Conversation"), **Message**, **Bubble**, **Prompt Input** (textarea + attach + Model Selector + send), **Model Selector**, **Checkpoint**, **Confirmation** (use for tool-call apply), **Context** (token/context meter), **Trace**, **Code Block**.
- `useChat` from `@ai-sdk/react` 4.x with AI SDK v7 **`DirectChatTransport({ agent })`** (exists in `ai@7.0.186`, verified in types): runs the Agent in-process, no `/api/chat` route, no server. Fits D1.
- Streaming, Stop, Regenerate, Edit & resend, Copy, branch from message.
- Threads in Dexie: list sidebar, rename, pin, delete, search.
- Model selector in the input bar.
- Attachments: drop PDF/DOCX/image/JD text → parsed locally, attached as text.
- Presets (system prompts, user-editable in Settings → Prompts): Mock interview (behavioral/STAR), Technical drill, Explain a gap, Tell me about yourself, Salary negotiation, Cover letter, Job-specific prep (pulls job card + JD).
- Context: profile summary auto-attached (toggle), job card optional (`@job` mention).
- Tool calls (AI SDK tools) that propose vault edits: `addProject`, `updateBullet`, `createJob`, `addStory`. Always shown as a diff card with Apply / Discard. Never silent writes.
- Mock interview mode: timer, one question at a time, feedback rubric after each answer, session summary saved to the job card. Voice via Web Speech API (Chrome) as later add-on.

---

## 8. Input surfaces (guided, smart)

- **Onboarding wizard** (first run): 1) import (PDF/DOCX/image/LinkedIn PDF/JSON Resume/skillDB JSON) or blank → 2) review parsed fields side by side with source → 3) pick theme + optional provider → done.
- **Omnibox / universal drop** (header + Home): paste or drop anything. Classifier (rules first, LLM optional):
  - looks like JD (responsibilities/requirements/company) → "Create job + tailor"
  - resume → import diff
  - URL: GitHub repo → project draft (public GitHub API, no key); job board URL → job card with URL (no scraping; CORS) + ask to paste JD
  - plain bullet → "Add to which experience?"
- **Structured editors**: experience/project cards, bullets as list items (drag reorder, inline edit, per-bullet tags: skills, impact metric), date pickers with "Present", skill tag input with autocomplete from skills dictionary, tech chips.
- **Bullet coach** inline: lint badges (§5) + "Rewrite" (AI) with 3 variants to pick.
- **Import diff/merge**: per entity incoming vs existing, fuzzy match (company+role, project name), accept/reject/merge each; auto-backup before apply.
- **Interop**: JSON Resume schema import/export; Reactive Resume JSON import (verify format).

---

## 9. Rendering (Typst)

- typst.ts in a Worker; compile JSON → Typst source → PDF bytes + SVG pages for preview.
- Templates: port the 6 existing (`Standard, Modern, Executive, Compact, Primary Box, Red Accent`) to `.typ` with shared data contract; add 2-4 more over time. Template = Typst file + manifest (name, thumbnail, options schema).
- **Design panel** (form controls, not prompts): template, accent color, font pair, size, margins, line height, section order (drag), section visibility, page size A4/Letter, 1-page enforce.
- **Fit to one page**: iterative compile shrinking spacing → font size within bounds; warns if still overflowing and lists longest items.
- Preview: SVG pages rendered inline (crisp, fast) with zoom/fit-width; PDF download from same compile (identical output). pdf.js viewer only for viewing uploaded external PDFs (already a dep; upgrade to current major).
- LLM never writes markup. LLM edits **content** only (`generateObject` on the resume JSON). Removes the "broken LaTeX" failure class.
- Power mode: CodeMirror 6 editor for the generated `.typ`, live recompile (debounced), errors mapped to lines.
- `.tex` export: keep `jsonToLatex` (deterministic) + Overleaf POST button. Fix its escaping tests.
- History stores: resume JSON + template + options + PDF blob (Dexie) → exact re-download.
- Fonts: bundle 3-4 OFL fonts subset; load from jsDelivr.

---

## 10. Parsing + ATS score

### 10.1 Parser (local, Worker)
- PDF: pdf.js text items with positions → lines → section detection by heading dictionary + font size/bold → field extractors (name = largest top text, email/phone/url regex, dates regex incl. "Present", bullets). Port ideas from OpenResume (MIT, browser-native).
- Hyperlinks: keep current link annotation extraction from PDFs.
- DOCX: mammoth `extractRawText` (BSD-2).
- Scanned PDF / image: detect low text density → tesseract.js v7 OCR (Apache-2.0) in Worker, lazy. **Not** scribe.js (AGPL).
- Optional AI pass: `generateObject` on raw text to fill gaps; per-section prompts (HackerRank `interviewstreet/hiring-agent` pattern: one prompt per section, MIT) when deterministic confidence is low.
- **"What an ATS sees" view**: extracted fields beside original PDF, red flags for missing name/email/phone/dates, multi-column reading-order problems, text-in-images.

### 10.2 Score (deterministic, explainable, 0-100)
No universal "ATS score" exists; label as "Estimated ATS readiness". Weights v1 (tunable constants, unit-tested):

| Group | Pts | Checks |
|---|---|---|
| Parse-ability | 30 | text extractable; standard headings; contact fields found; dates parseable; single-column order; no critical text in images/headers; file type PDF/DOCX |
| JD match (if JD given) | 35 | hard skills/tools overlap (weighted by JD frequency + "required" section 2x); job title similarity; education req; soft skills (low weight); synonym map (JS↔JavaScript, k8s↔Kubernetes, etc.) |
| Content quality | 25 | % bullets with metrics; strong action verbs; bullet length 1-2 lines; buzzword/cliché count; first-person; tense consistency; repetition |
| Format | 10 | 1-2 pages; font count ≤ 2; consistent date format; length vs experience |

Without JD: JD group excluded, score rescaled to 100.
Bands (Resume Worded-style): 85+ strong, 75-84 good, 60-74 fair, <60 needs work. Jobscan-style match target 75%+.
Output: score, per-group bars, checklist of failed checks each with explanation + Fix action (jump to field / AI rewrite if model available).
Optional AI layer (clearly labelled): semantic match + rewrite suggestions; HackerRank-style category rubric for SWE roles (open source, projects, production, skills) as an extra "Recruiter view".
Inputs: uploaded external PDF, any History item, or live builder output. Score stored on job card.

---

## 11. Job tracker

```ts
type Job = {
  id: string; company: string; role: string; url?: string; location?: string;
  remote?: 'onsite'|'hybrid'|'remote'; salaryMin?: number; salaryMax?: number; currency?: string;
  source?: string; jd?: string; contacts?: {name: string; email?: string; role?: string}[];
  stage: StageId; priority?: 1|2|3; tags: string[]; notes: string;
  resumeId?: string; coverLetterId?: string; atsScore?: number;
  nextAction?: { text: string; due?: string };
  createdAt: string; updatedAt: string;
};
type JobEvent = { id: string; jobId: string; at: string; type: 'stage'|'note'|'applied'|'interview'|'offer'|'rejected'; from?: StageId; to?: StageId; text?: string };
```
- Stages (configurable): Wishlist → Applied → OA/Screen → Interview → Offer → Rejected / Ghosted / Withdrawn.
- **Views**: Kanban (dnd-kit `@dnd-kit/react`, keyboard DnD), Table (TanStack Table: sort/filter/group, column picker, CSV export), Calendar (interviews/next actions), later Univer grid (D10).
- Every stage move = `JobEvent` (timeline per job). Deterministic, auditable.
- Add job: omnibox paste JD → extract company/role/location/salary by rules (AI optional) → card.
- Card detail sheet: JD with highlighted matched/missing skills, linked resume (open/compile), ATS score, timeline, notes (markdown), contacts, next action.
- **"Tailor for this job"** → Builder prefilled; result linked back.
- Stats: funnel, response rate, median days per stage, apps/week, by source. shadcn Chart.
- Reminders: "no movement in N days" badges + Today list on Home; `.ics` export of interviews/next actions. (No push: no server.)
- Bookmarklet (later): "Save to skillDB" opens app with `?jd=` prefilled from selection.

---

## 12. Settings (sidebar sections)

1. **General**: display name, page size default (A4/Letter), date format, language.
2. **Appearance**: mode (System/Light/Dark), palette preset, accent, density, radius, font, reduced motion. Live preview.
3. **Providers & Keys**: §3.3 cards.
4. **Models**: default + per-task routing + fallbacks, temperature, max tokens, catalog refresh.
5. **On-device (Beta)**: capability report, downloads, cache size, delete.
6. **Prompts**: view/edit/reset every system prompt (tailor, extract, rewrite, coach presets).
7. **Resume defaults**: template, font, accent, section order, one-page, ATS-safe mode.
8. **Job tracker**: stages, reminder days, default view.
9. **Data & Privacy**: export/import (§13), backups list (restore/delete), storage usage (`navigator.storage.estimate()`), persist-storage request, vault lock (passphrase), reset (typed confirm).
10. **Shortcuts**: list (+ rebind later).
11. **About**: version, changelog, licenses, GitHub link.

URL per section (`/settings/appearance`) so it's linkable.

---

## 13. Export / import

**Export dialog** (checkbox tree, all on except keys):
- Vault (profile) · Resumes + PDFs · Jobs + events · Chats · Prompts · Preferences · **API keys (off)**.
- Ticking API keys → inline warning: "Keys will be written in plain text. Anyone with this file can spend on your accounts." Choices: *Exclude* (default) / *Include encrypted (passphrase)* / *Include plain*.

**Formats**:
| File | Content |
|---|---|
| `skilldb-backup-YYYY-MM-DD.json` | `{ format: 'skilldb', version: 2, exportedAt, data: {...} }`, zod-validated on import |
| `cv.md` | Full vault as clean Markdown (all experience, projects, skills, education, misc). Paste-into-any-LLM friendly |
| `cv.pdf` | Master CV (everything) via Typst, chosen template |
| `resume.json` | JSON Resume schema |
| `skilldb-export.zip` | All above + every History PDF + `.tex` files (fflate, tiny) |

**Import**: detect type (skillDB v1 = current shape, v2, JSON Resume, PDF/DOCX/MD) → migrate v1 → v2 → preview diff (§8) → Merge or Replace. Auto-snapshot before apply (existing `backups` concept, moved to Dexie, keep last 10).
Keys in an imported file: shown masked, user chooses to import or skip.

---

## 14. Data model (Dexie)

```ts
db.version(1).stores({
  profile:   'id',                       // singleton 'me', whole ProfileData doc (current shape) -> trivial migration, no joins
  stories:   'id, *tags',                // STAR bank
  resumes:   'id, jobId, createdAt',     // json + template + options
  files:     'id, kind, createdAt',      // PDF blobs, uploads
  jobs:      'id, stage, updatedAt, company',
  jobEvents: 'id, jobId, at',
  threads:   'id, updatedAt', messages: 'id, threadId, createdAt',
  keys:      'id, providerId, priority',
  models:    'id, providerId',           // catalog cache
  prompts:   'id', settings: 'key', backups: 'id, createdAt'
});
```
**Migration from v1**: on boot, if `localStorage['skilldb-storage']` (current zustand persist key) exists and Dexie empty → transform (string keys → `ApiKey[]`, ids kept) → write in one transaction → mark migrated → keep old key 30 days → delete. Fixture test with a real v1 export.

---

## 15. More feature ideas (backlog, unprioritised)

- Cover letters per job (same template system).
- Resume versions diff (side by side, word-level).
- JD analyzer: required vs nice-to-have, seniority, red flags, gap vs vault.
- Skill gap map across saved JDs ("Kubernetes in 70% of targets, missing from vault").
- STAR story bank, tagged by competency; coach pulls from it.
- Brag doc / weekly achievement log → later becomes bullets.
- LinkedIn headline/about generator from vault.
- Outreach + follow-up email drafts per job (mailto: links).
- Multi-persona vault ("SWE", "Data") = saved selections + summary.
- Local semantic search over vault (transformers.js embeddings, small model).
- PII redaction before cloud LLM calls (replace name/email/phone with tokens, restore after).
- Public share: export static single-file HTML resume (no hosting by us).
- GitHub stats card in projects (stars, langs) via public API.

---

## 16. Phases

Every phase: `npm run lint && npm test && npm run build` green, Vercel preview deploy checked, commit + push.

### Phase 0: Safety + deploy (small, first)
- **Goal**: stop leaks, deploy static.
- Tasks: upgrade Vite 6→8, pdfjs-dist 5→6, `@vitejs/plugin-react`, Tailwind (fix breaks, app still runs); remove unused deps + stray AI Studio files; delete LLM raw-LaTeX path (`generateLaTeXResume`); remove `define process.env.GEMINI_API_KEY` + env fallback in `ai.ts`; export dialog with keys excluded by default + warning; versioned export; `sonner` replaces `alert()`/`confirm()`; delete `server.ts`/Express, add `vercel.json`; add Vitest.
- **Acceptance**: built bundle contains no `GEMINI_API_KEY` value (grep `dist/`); default export JSON has no keys; app deploys on Vercel Hobby as static.
- **Verify**: `rg -c AIza dist/` = 0; unit test on export builder.

### Phase 1: Foundation
- **Goal**: design system + storage.
- Tasks: shadcn init, tokens, 3 palette proposals (user picks), theme system, sidebar layout, Cmd+K, Settings shell with sections; Dexie + v1 migration; Safari/data-loss guard (persist(), install prompt, backup nag, optional folder auto-backup); route restructure.
- **Acceptance**: v1 fixture migrates losslessly (test); theme persists without flash; Lighthouse a11y ≥ 95.

### Phase 2: AI layer + BYOK
- **Goal**: all providers, smooth selection, no-AI gating.
- Tasks: AI SDK v7 + adapters (§3.1), provider cards, multi-key + rotation (tests), test-key, key prefix detection, catalog (models.dev + live), ModelSelector, per-task routing, zod schemas for extract/tailor, vault lock, usage counters.
- **Acceptance**: each browser-direct provider streams a reply from a deployed preview (manual matrix checklist); zero-key user can use every non-AI page; rotation unit tests pass.

### Phase 3: Rendering
- **Goal**: real PDFs, great preview.
- Tasks: typst.ts worker, port 6 templates, design panel, fit-to-page, SVG preview, PDF download, `.tex` export retained, History stores PDF blob; remove `react-to-print` + HTML template.
- **Acceptance**: same JSON+options → byte-identical PDF twice (templates set `#set document(date: none)`; untested in typst.ts, fall back to "identical text + layout" if PDF IDs still differ); compile < 500 ms warm on mid laptop; snapshot tests per template.

### Phase 4: Input + import/export
- Tasks: wizard, omnibox classifier, structured editors, bullet lint, import diff/merge, JSON Resume in/out, cv.md, cv.pdf, zip.
- **Acceptance**: round-trip export → import = identical DB (test); 5 fixture resumes import with expected fields.

### Phase 5: Parser + ATS
- Tasks: pdf.js section parser, mammoth, tesseract.js OCR, "what ATS sees" view, scoring engine + checklist, optional AI layer.
- **Acceptance**: engine pure + ≥ 30 unit tests; 5 fixtures produce stable scores; scanned PDF fixture extracts name/email.

### Phase 6: Chat
- Tasks: AI Elements chat, threads, presets, attachments, tool calls with diff-apply, mock interview mode.
- **Acceptance**: stream/stop/regenerate work on OpenAI, Anthropic, Gemini, Groq, OpenRouter; tool call never writes without Apply.

### Phase 7: Jobs
- Tasks: Dexie tables, kanban, table, detail sheet, events timeline, stats, reminders, .ics, tailor link.
- **Acceptance**: 500 fake jobs stay smooth (virtualised); stage history correct after reorder (test).

### Phase 8: On-device (beta)
- Tasks: capability check, download manager, Bonsai via transformers.js worker, Chrome Prompt API, WebLLM, AI SDK custom provider wrapper, eval harness + report.
- **Acceptance**: eval report committed; per-task enablement driven by eval thresholds; app unaffected on browsers without WebGPU.

### Phase 9: Extras
- Univer grid view (lazy route), cover letters, JD analyzer, skill gap, PWA polish, bookmarklet.

---

## 17. Risks

| Risk | Mitigation |
|---|---|
| Keys in browser are readable by any XSS | Strict CSP (Vercel headers), no `dangerouslySetInnerHTML` on untrusted text, sanitize markdown, optional vault lock |
| Provider CORS policy changes | Test-key reports `cors_blocked` clearly; matrix re-checked by a scheduled CI job (preflight curl) |
| NIM users disappointed (no direct) | Honest card + OpenRouter / self-host paths (D5) |
| Hobby bandwidth / ToS | Heavy assets from jsDelivr/HF; commercial use needs Pro |
| typst.ts WASM size on mobile | Lazy load on Build route, cache via service worker |
| Bonsai JSON quality unknown | Eval gate before enabling extraction |
| models.dev schema/licence changes | Curated fallback list; adapter isolates schema |
| AI Elements names/APIs moved (shadcn rewrite Oct 2026) | Verify on ui.shadcn.com before Phase 6; components are copied source anyway |
| localStorage → Dexie migration data loss | Keep old key 30 days; fixture tests; auto-backup |

---

## 18. Open questions

Answered so far: Typst + .tex export · browser-direct only · local-only · on-device experimental (Bonsai 1.7B/4B/8B, Gemini Nano, WebLLM) · NIM strictly client-side · Univer later.

Answered 2026-12-01 (round 3):
- P1 Safari wipe → **full guard**: `navigator.storage.persist()`, install-as-app prompt (Safari), "last backup N days ago" nag, optional auto-backup to a user folder (File System Access, Chromium). Phase 1.
- P12 deps → **upgrade in Phase 0** (Vite 8, pdfjs-dist 6, plugin-react, Tailwind latest) before shadcn work.
- P15 → **free personal/OSS, stays on Vercel Hobby**. Heavy assets on jsDelivr/HF.
- P18 → **drop LLM raw-LaTeX path**. AI edits content only; `.tex` export + Overleaf stay.

Still open (decide in phase, not blocking):
1. Palette: 3 rendered proposals in Phase 1.
2. Which 2-4 new Typst templates first.
3. Repo licence (MIT suggested; all deps compatible).

---

## 19. References

- AI Elements (shadcn, replaces AI SDK Elements): https://ui.shadcn.com/docs/ai-elements , https://ui.shadcn.com/docs/changelog/2026-10-ai-elements
- Vercel AI SDK providers: https://ai-sdk.dev/providers/ai-sdk-providers , openai-compatible: https://ai-sdk.dev/providers/ai-sdk-providers/openai-compatible
- AI Gateway BYOK (rejected): https://vercel.com/docs/ai-gateway/authentication-and-byok/byok
- Vercel limits: https://vercel.com/docs/functions/limitations
- LiteLLM deploy (rejected): https://docs.litellm.ai/docs/proxy/deploy
- models.dev: https://models.dev/api.json
- OpenRouter models / limits: https://openrouter.ai/docs/api/api-reference/models/get-models , https://openrouter.ai/docs/api/reference/limits
- Groq rate limits: https://console.groq.com/docs/rate-limits
- Anthropic models / rate limits: https://platform.claude.com/docs/en/api/models/list , https://platform.claude.com/docs/en/api/rate-limits
- Anthropic browser header: https://simonwillison.net/2024/Aug/23/anthropic-dangerous-direct-browser-access/
- Gemini OpenAI compat + CORS thread: https://aistudio.google.com/docs/openai , https://discuss.ai.google.dev/t/gemini-api-cors-error-with-openai-compatability/58619
- NVIDIA CORS thread: https://forums.developer.nvidia.com/t/cors-errorn/310112
- Bonsai: https://huggingface.co/collections/prism-ml/bonsai-demos , https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX , https://github.com/nbardy/bonzai-webgpu
- transformers.js v4: https://huggingface.co/blog/transformersjs-v4
- WebLLM: https://github.com/mlc-ai/web-llm , https://webllm.mlc.ai/models/
- Chrome Prompt API: https://developer.chrome.com/docs/ai/prompt-api
- typst.ts: https://github.com/Myriad-Dreamin/typst.ts
- BusyTeX (rejected, AGPL): https://github.com/TeXlyre/texlyre-busytex
- HackerRank hiring-agent: https://github.com/interviewstreet/hiring-agent
- OpenResume: https://github.com/xitanggg/open-resume
- Resume Worded scoring: https://resumeworded.com/score-guide.php ; Jobscan: https://jobscan.co/jobscan-tutorial
- tesseract.js: https://github.com/naptha/tesseract.js/releases ; mammoth: https://github.com/mwilliamson/mammoth.js
- Reactive Resume: https://github.com/amruthpillai/reactive-resume
- Univer: https://github.com/dream-num/univer
- dnd-kit: https://registry.npmjs.org/@dnd-kit/react/latest ; Dexie: https://registry.npmjs.org/dexie/latest
- shadcn studio pricing: https://shadcnstudio.com/pricing ; tweakcn: https://github.com/jnsahaj/tweakcn

---

## 20. Verification log (2026-12-01)

| Item | Method | Result |
|---|---|---|
| CORS, chat endpoints | `OPTIONS` preflight with the **exact headers AI SDK v7 sends** (captured by stubbing `fetch` in each provider) | ✅ OpenAI, Anthropic (+browser header), Gemini, Groq, OpenRouter, Mistral, Cerebras, DeepSeek, xAI, Together. ❌ NVIDIA NIM (no `Access-Control-Allow-Origin`) |
| CORS, `/models` endpoints | preflight GET + real 401 with bogus key | ✅ all except NIM; error bodies readable (CORS on 4xx) |
| Anthropic browser header | 401 with vs without `anthropic-dangerous-direct-browser-access` | Without: no ACAO. With: ACAO `*`. SDK does **not** add it by default |
| Package versions / licences | `npm view` | `ai` 7.0.186, `@ai-sdk/react` 4.0.191, providers 3-5.x, `@openrouter/ai-sdk-provider` 3.1.0, `@myriaddreamin/typst.ts` 0.7.0, `@huggingface/transformers` 4.3.2, `@mlc-ai/web-llm` 0.2.89, `tesseract.js` 7.0.0, `mammoth` 1.13.0 (BSD-2), `dexie` 4.4.7, `@dnd-kit/react` 0.5.3, `@tanstack/react-table` 9.3.1, `pdfjs-dist` 6.5.438, `vite` 8.4.0, `zod` 4.6.7, `@univerjs/presets` 1.6.2. All MIT/Apache/BSD |
| `DirectChatTransport` | read `ai@7` type defs | exists; takes `{ agent, options }`, in-process, no HTTP |
| Key pages | HEAD (follow redirects) | 200: OpenAI, Anthropic (→ platform.claude.com/settings/keys), Gemini, Groq, OpenRouter, NVIDIA, Mistral, Cerebras, Together, Ollama, LM Studio. 403 (bot wall): DeepSeek, xAI |
| models.dev | GET headers + LICENSE | 6.6 MB, CORS `*`, `max-age=0`, MIT |
| Bonsai ONNX | HF API | 1.7B q1 292 MB, 4B q1f16 584 MB, 8B q1f16 1.19 GB, Apache-2.0, transformers.js; `webml-community/bonsai-webgpu` static Space exists |
| shadcn AI Elements names | docs search | Chat, Message, Bubble, Prompt Input, Model Selector, Checkpoint, Confirmation, Context, Trace, Code Block. No "Conversation" |
| Vercel Hobby | fair-use docs (updated 2026-07-29) | 100 GB transfer, 1M function invocations, non-commercial only, overage = 30-day block |
| Chrome LNA | Chrome docs | Chrome 142+: public https page → localhost fetch needs user permission |
| Safari ITP | WebKit docs/bugs | Script-writable storage (IndexedDB) wiped after 7 days of Safari use without visiting; Home Screen web apps exempt |
| Repo deps | `rg` imports | `form-data`, `tar`, `dotenv`, `motion` unused; `express` only in `server.ts`. Stray AI Studio files: `main.tar.gz`, `main.tex`, `metadata.json` |

Not verified: typst.ts reproducible PDFs, transformers.js `q1` dtype, real tok/s for any on-device model, DeepSeek/xAI key pages in a real browser, free-tier limits for Cerebras/xAI/Together, Reactive Resume JSON export format.

---

## 21. Known problems in this spec (self-review)

| # | Problem | Fix / decision needed |
|---|---|---|
| P1 ✅ full guard | **Safari wipes IndexedDB after 7 days of not visiting** (ITP). With local-only data (D2), a Safari user can silently lose their whole vault. | Must mitigate: install-as-app prompt (exempt), `navigator.storage.persist()`, "last backup N days ago" nag, optional auto-backup to a user folder (File System Access, Chromium only). **Q for user.** |
| P2 | **Ollama/LM Studio from the deployed site** needs both server CORS config *and* Chrome 142+ Local Network Access permission. Not "just works". | Setup wizard with copy-paste commands + detect denied permission + instructions. |
| P3 | **CSP vs custom endpoints**: custom OpenAI-compatible URLs mean `connect-src` must allow `https:` + `http://localhost:*` / `127.0.0.1`. CSP can't block exfiltration to arbitrary https hosts. | Accept; rely on no-HTML-injection discipline + sanitised markdown. Also need `'wasm-unsafe-eval'` (typst, tesseract, transformers) and jsDelivr / HF in `script-src`/`connect-src`. |
| P4 | **Keys in localStorage/IndexedDB are readable by any XSS or malicious extension.** Vault lock only protects at rest. | Accepted BYOK trade-off; state it plainly in UI. |
| P5 | v2 said AI SDK v6. **It's v7.** Provider package majors differ (openai 4, xai 5, cerebras 3...). | Fixed. Pin exact versions in Phase 2. |
| P6 | v2 listed "Conversation" component. **Doesn't exist in shadcn AI Elements** (now "Chat" on Message Scroller). | Fixed. |
| P7 | Anthropic browser header described as automatic. **It isn't.** | Fixed: pass `headers` explicitly. |
| P8 | Bare `sk-` key prefix detection is ambiguous. | Fixed: ask or probe. |
| P9 | "Byte-identical PDF" acceptance may be impossible (PDF IDs/timestamps). | Softened, needs spike. |
| P10 | Dexie schema split profile into 5 tables: needless joins + harder migration. | Fixed: one profile doc. |
| P11 | NIM "via OpenRouter" overstated: OpenRouter serves the same *open-weight* models from other hosts, not NVIDIA's endpoint, credits or exclusive models. | Reword card copy honestly. |
| P12 ✅ Phase 0 | **Stale deps**: Vite 6 (8 current), pdfjs-dist 5 (6 current), TanStack Table now v9. Upgrades are their own risk. | **Q for user**: upgrade in Phase 0 or only as needed. |
| P13 | Bonsai JSON extraction quality and tok/s are vendor/blog claims only. | Eval gate already in §4. First Phase 8 task = spike. |
| P14 | On-device + typst + OCR + Univer all lazy WASM: total cold download on a fresh device could be 15 MB (no on-device) to 1.2 GB (8B). Mobile users. | Capability check + explicit opt-in + size shown before every download. |
| P15 ✅ free/OSS | Hobby = **non-commercial**. Any monetisation (ads, paid tier, even donations wording) may breach. Overage blocks the app for 30 days. | **Q for user.** Heavy assets off-Vercel already planned. |
| P16 | Scope is huge (10 phases) for one dev. | Phases 0-3 = usable v2; 4-7 = differentiators; 8-9 = bonus. Ship after each. |
| P17 | Removing `react-to-print` HTML template loses the instant "no WASM" fallback on very old browsers. | Accept (typst.ts needs only WASM, universal since 2017). |
| P18 ✅ dropped | LLM raw-LaTeX path conflicts with "LLM edits content only". | **Q for user.** |
