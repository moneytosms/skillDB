<h1 align="center">skillDB</h1>

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="skillDB: a privacy-first career vault in your browser. Paste a job description, get a tailored LaTeX resume.">
</p>

skillDB is a privacy-first resume and skills management platform that lives in your browser.

It acts as a personal career vault, storing all your experiences, projects, education, and skills. When you find a job you want to apply for, simply paste the job description, and skillDB uses AI (via your own local API keys) to generate a highly tailored, ATS-friendly LaTeX resume.

<p align="center">
  <img src="./assets/readme/flow.svg" width="100%" alt="Your local profile vault and a pasted job description go to your own AI key, producing a LaTeX resume as A4 PDF, .tex source or Overleaf project.">
</p>

## Features

- **Local Vault**: All your data is stored locally in your browser (IndexedDB). No servers, no tracking.
- **Magic Import**: Quickly populate your profile by uploading your existing PDF resume or pasting text. The AI extracts information (including preserving clickable hyperlinks from PDFs) and intelligently merges it with your existing data to ensure no duplicates.
- **AI Resume Generation**: Contextualizes your profile data against a target job description to build a custom, one-page resume. Choose exactly which experiences and projects to highlight.
- **Real PDFs in the browser**: Typst compiles your resume to PDF on your device, with a live preview, a design panel (font, size, margins, spacing, section order) and fit to one page. You can still download `.tex` or open it in Overleaf.
- **Multiple AI Providers**: Bring your own keys for Gemini, OpenAI, Anthropic, Groq, OpenRouter, Mistral, Cerebras, DeepSeek, xAI, Together or any OpenAI-compatible endpoint. Keys stay in your browser, with optional passphrase lock, multi-key rotation and per-task model routing.
- **Interview Coach**: Chat with an AI assistant that holds your entire profile context. Practice for behavioral questions, address resume gaps, and get personalized advice tailored to your career history.
- **Multiple Resume Templates**: Choose from 6 Typst templates (Standard, Modern, Executive, Compact, Primary Box, Red Accent), or edit the template source directly in power mode.
- **Export & Import**: Full data portability via JSON export/import. Keep your profile securely backed up. You can also completely reset your local data at any time from Settings.
- **History Tracking**: Saves every generated resume, plus the exact PDF you downloaded, so you can re-download it byte for byte.
- **Light & Dark Mode**: A beautiful interface inspired by modern design principles.

## Getting Started

Run it locally (Node.js required):

```bash
npm install
npm run dev     # Vite dev server: http://localhost:5173
npm test        # Vitest
npm run build   # static build into dist/
```

skillDB is a static single-page app. Deploy it on Vercel (Hobby) as a static site; `vercel.json` provides the SPA rewrites and asset caching.

Then, in the app:

1. Go to the Settings page and enter the API keys for the AI providers you wish to use.
2. Select your preferred AI Provider and Model in the Settings.
3. Fill out your Profile manually, or use the **Magic Import** feature to bootstrap your vault from an existing resume PDF.
4. Prepare for an application by heading to the Resume Builder. Select relevant experience, paste a job description, and generate your tailored resume!
5. Review the structural HTML preview, pick your preferred design template, and click "Download A4 PDF" to trigger the LaTeX compilation.
6. Navigate to the **Interview Coach** to practice interview questions based on your background.

## Security headers (CSP)

`vercel.json` sends a strict `Content-Security-Policy` on every route, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. API keys live in the browser, so the policy limits what injected script could do:

- `default-src 'self'`: anything not listed below must come from the app's own origin.
- `script-src 'self' 'wasm-unsafe-eval'`: only bundled scripts run; no `'unsafe-inline'` or `'unsafe-eval'`. `wasm-unsafe-eval` is needed for WebAssembly (typst, tesseract, transformers.js).
- `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`: app styles plus the Google Fonts stylesheet; inline styles are used by the UI.
- `font-src 'self' data: https://fonts.gstatic.com`: Google Fonts files.
- `img-src 'self' data: blob:`: local images, data URIs and generated blob previews.
- `worker-src 'self' blob:`: bundled workers and blob workers for parsing.
- `connect-src 'self' <provider hosts> http://localhost:* http://127.0.0.1:* https:`: AI provider APIs, models.dev, jsDelivr and Hugging Face for wasm and model weights, and local endpoints (Ollama, LM Studio). `https:` is required because custom OpenAI-compatible endpoints can be any HTTPS host (SPEC §21 P3). The policy therefore cannot stop data being sent to an arbitrary HTTPS host; defence relies on no HTML injection and sanitised markdown.
- `form-action 'self' https://www.overleaf.com`: the Overleaf export form may only POST to Overleaf.
- `frame-ancestors 'none'`: the app cannot be framed (clickjacking).
- `object-src 'none'`: no plugins or `<object>`/`<embed>`.
- `base-uri 'self'`: stops injected `<base>` tags from redirecting relative URLs.

The only allowed inline script is the theme pre-paint script, allowed by sha256 hash (added in #8). Any other inline script will be blocked by the browser.
