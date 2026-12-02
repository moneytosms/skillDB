// Regenerates the offline model list shipped in the bundle from models.dev. Run: node scripts/build-fallback-catalog.mjs
import { writeFileSync } from 'node:fs';
import { slimModelsDev } from '../src/lib/ai/modelsDev.ts';

const api = await (await fetch('https://models.dev/api.json')).json();
const models = slimModelsDev(api, 12);
writeFileSync(new URL('../src/lib/ai/catalog-fallback.json', import.meta.url), JSON.stringify(models) + '\n');
console.log(`wrote ${models.length} models`);
