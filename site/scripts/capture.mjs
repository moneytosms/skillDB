// Records app screenshots on SYNTHETIC data only (fixture profile "Priya Raman").
// Needs the skillDB dev server (Vite serves src/ modules, used here to seed IndexedDB).
// Usage: BASE_URL=http://localhost:5179 node scripts/capture.mjs
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL ?? "http://localhost:5179";
const OUT = join(here, "../src/assets/screens");
mkdirSync(OUT, { recursive: true });

const executablePath = existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
const browser = await chromium.launch({ executablePath });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: BASE, colorScheme: "dark", deviceScaleFactor: 1 });
const page = await ctx.newPage();

async function settle() {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
}
async function shot(name) {
  await settle();
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log("shot", name);
}

// Seed: fixture profile into the Dexie `profile` table, then reload so the store hydrates.
await page.goto("/welcome");
await page.evaluate(async () => {
  const { FIXTURE_PROFILES } = await import("/src/lib/parse/fixtures/profiles.ts");
  const { saveProfile } = await import("/src/lib/db.ts");
  await saveProfile(FIXTURE_PROFILES[0].profile);
});
const JD = `Senior Backend Engineer, Payments Platform

We are hiring a senior backend engineer to own our ledger and payouts services.
You will design event-driven pipelines on Kafka, write Go and TypeScript services,
run them on Kubernetes in AWS, and lead a small team. PostgreSQL experience,
idempotent API design and on-call ownership are required. Bonus: open source work.`;
const dismiss = async () => {
  await page.waitForTimeout(1800); // toast appears late
  const later = page.getByRole("button", { name: "Remind me later" });
  if (await later.count()) await later.click();
};
await page.goto("/");
await dismiss();
await shot("home-desktop");
await page.goto("/profile");
await dismiss();
await shot("vault-desktop");
await page.goto("/builder");
await dismiss();
await page.waitForTimeout(1500);
await page.getByPlaceholder(/Paste the requirements/).fill(JD);
await page.getByRole("button", { name: "Build without AI" }).click();
await page.waitForTimeout(6000);
await dismiss();
await shot("builder-desktop");
// The compiled resume itself (Typst preview <img>), at 2x for the landing's A4 sheet.
const b64 = await page.locator("img[alt]").last().evaluate(async (img) => {
  const blob = await (await fetch(img.src)).blob();
  return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1]); f.readAsDataURL(blob); });
});
writeFileSync(join(here, "../public/resume-sheet.svg"), Buffer.from(b64, "base64"));
await page.goto("/ats");
await dismiss();
await shot("ats-desktop");
await browser.close();
