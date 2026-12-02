<h1 align="center">skillDB</h1>

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="skillDB: a privacy-first career vault in your browser. Paste a job description, get a tailored LaTeX resume.">
</p>

**A private career vault that cuts a resume to fit the job.** Your jobs, projects and skills live in your browser. Paste a job description and skillDB assembles a one-page, ATS-friendly resume from the parts that match, using your own AI key, or no AI at all.

<p align="center">
  <a href="https://skill-db.vercel.app"><b>Open the app</b></a> &nbsp;·&nbsp;
  <a href="https://moneytosms.github.io/skillDB/">Project site</a> &nbsp;·&nbsp;
  <a href="#getting-started">Run it locally</a>
</p>

<p align="center">
  <img src="./assets/readme/builder.png" width="100%" alt="The skillDB resume builder: a design panel on the left and a compiled one-page resume preview on the right, on a synthetic demo profile.">
</p>

<p align="center"><sub>Demo profile is synthetic. The preview is compiled in the browser with Typst.</sub></p>

## How it works

<p align="center">
  <img src="./assets/readme/flow.svg" width="100%" alt="Your local profile vault and a pasted job description go to your own AI key, producing a LaTeX resume as A4 PDF, .tex source or Overleaf project.">
</p>

1. **Fill the vault** by hand in a guided, stepped form, or import an existing PDF or text resume.
2. **Paste a job description.** Terms are matched against the vault; AI (your key) or the rule-based mode picks and words the entries.
3. **Review and export.** Live Typst preview, six templates, design panel, fit to one page. Download PDF or `.tex`, or open in Overleaf.

## What is in it

- **Local vault**: data stays in IndexedDB in your browser. No servers, no tracking.
- **Magic import**: PDF or pasted text in, structured profile out, hyperlinks preserved, merged without duplicates.
- **Real PDFs on-device**: Typst compiles in the browser; every generated resume and the exact PDF you downloaded are kept in History.
- **Bring your own AI**: Gemini, OpenAI, Anthropic, Groq, OpenRouter, Mistral, Cerebras, DeepSeek, xAI, Together or any OpenAI-compatible endpoint. Optional passphrase lock, multi-key rotation, per-task model routing. A no-AI mode and an on-device model (beta) exist too.
- **ATS check, job tracker, interview coach, cover letters**: score a resume against a job description, track applications, practise with a coach that holds your profile.
- **Portable**: full JSON export and import, reset any time from Settings.

## Getting Started

Needs Node.js.

```bash
npm install
npm run dev     # Vite dev server: http://localhost:5173
npm test        # Vitest
npm run build   # static build into dist/
```

skillDB is a static single-page app. Deploy it on Vercel (Hobby) as a static site; `vercel.json` provides the SPA rewrites and asset caching. In the app: add a provider key in Settings (or use no-AI mode), fill the Vault, then open Build and paste a job description.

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

## License

MIT, see [LICENSE](./LICENSE).
