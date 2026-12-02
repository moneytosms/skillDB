// HEADs every provider "Get key" and docs URL; exits 1 on a 404/5xx or network failure.
import { PROVIDERS } from '../src/lib/ai/providers.ts';

const urls = Object.values(PROVIDERS).flatMap((d) => [d.keyUrl, d.docsUrl]).filter(Boolean);
let failed = 0;
for (const url of urls) {
  const res = await fetch(url, { method: 'HEAD', redirect: 'manual' }).catch(() => ({ status: 0 }));
  // Some consoles (DeepSeek, xAI) answer bots with 401/403/405; that still proves the page exists.
  const ok = (res.status >= 200 && res.status < 400) || [401, 403, 405].includes(res.status);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${res.status} ${url}`);
}
process.exit(failed ? 1 : 0);
