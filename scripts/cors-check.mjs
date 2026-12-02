// Preflights every cloud provider from a browser-like origin; exits 1 if any stopped allowing it.
import { PROVIDERS } from '../src/lib/ai/providers.ts';

const origin = process.env.APP_ORIGIN ?? 'https://skilldb.vercel.app';
const headers = {
  anthropic: 'x-api-key,anthropic-version,anthropic-dangerous-direct-browser-access,content-type',
  gemini: 'x-goog-api-key,content-type',
};

let failed = 0;
for (const [id, def] of Object.entries(PROVIDERS)) {
  if (def.editableBaseURL) continue; // custom and local servers are configured by the user
  if (def.baseURL === 'on-device') continue; // no server: models run in the browser
  const res = await fetch(`${def.baseURL}/models`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': headers[id] ?? 'authorization,content-type',
    },
  }).catch((err) => ({ status: 0, headers: new Headers(), err }));
  const allow = res.headers.get('access-control-allow-origin');
  const ok = allow === '*' || allow === origin;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(11)} ${res.status} allow-origin=${allow ?? '-'}`);
}
process.exit(failed ? 1 : 0);
