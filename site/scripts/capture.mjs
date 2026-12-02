// Records app screenshots on SYNTHETIC data only (demo profile "Rick Astley").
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
const RICK = {
  personalInfo: { name: "Rick Astley", email: "rick.astley@example.com", phone: "+44 20 7946 0001", location: "Manchester, UK", linkedin: "https://linkedin.com/in/rickastley", github: "https://github.com/rickastley", website: "https://rickastley.example.com" },
  summary: "Backend engineer with 8 years on payments and event pipelines. Builds ledgers and queues that retry safely, never drop an event, and are easy to be on call for.",
  experience: [
    { company: "Never Gonna Give You Up Labs", role: "Senior Backend Engineer", startDate: "2021-03", endDate: "", current: true, bullets: [
      "Cut payout reconciliation from 6 hours to 40 minutes by moving batch jobs to a Kafka streaming pipeline.",
      "Led a 4-engineer team that shipped idempotent retries for the ledger API, removing duplicate payouts entirely.",
      "Run 12 Go and TypeScript services on Kubernetes in AWS at 99.99% availability.",
      "Wrote the on-call runbook now used by 3 payments teams; paging volume fell 60%." ] },
    { company: "Stock Aitken Waterman Systems", role: "Software Engineer", startDate: "2018-07", endDate: "2021-02", bullets: [
      "Built the event deduplication service handling 1B events per day.",
      "Reduced p99 ingest latency by 45% with batching and PostgreSQL index changes.",
      "Mentored 3 junior engineers; two were promoted within 18 months.",
      "Owned the migration of 200 schemas to PostgreSQL 15 with zero downtime." ] },
    { company: "Hit Factory Digital", role: "Junior Developer", startDate: "2016-10", endDate: "2018-06", bullets: [
      "Built the royalty statement API in Node.js, replacing a spreadsheet process used by 30 artists.",
      "Added integration tests that caught 90% of regressions before release.",
      "Automated deploys with GitHub Actions, cutting release time from 2 hours to 10 minutes." ] },
    { company: "Newton-le-Willows Campus Studio", role: "Marketing intern", startDate: "2016-06", endDate: "2016-09", bullets: ["Ran the studio mailing list and weekly social posts."] },
  ],
  education: [{ institution: "University of Manchester", degree: "B.Sc. Computer Science", startDate: "2014-09", endDate: "2018-05", cgpa: "3.8" }],
  projects: [
    { name: "Ledgerlite", description: "Open source double-entry ledger for small teams. 1.2k GitHub stars; used in production by 40 companies.", technologies: ["Go", "PostgreSQL"] },
    { name: "NeverDrop", description: "Durable job queue with idempotent retries and a dead-letter inspector.", technologies: ["TypeScript", "Kafka"] },
    { name: "Rollcall", description: "CLI that replays production Kafka traffic into staging for load tests.", technologies: ["Go", "Kafka"] },
  ],
  skills: [
    { category: "Languages", items: ["Go", "TypeScript", "Python", "SQL"] },
    { category: "Infrastructure", items: ["Kafka", "Kubernetes", "AWS", "Terraform"] },
    { category: "Practices", items: ["Idempotent API design", "On-call", "Incident review", "Mentoring"] },
  ],
  miscellaneous: [
    { type: "Certification", title: "Certified Kubernetes Administrator", subtitle: "CNCF", date: "2022", description: "" },
    { type: "Other", title: "Choir treasurer", subtitle: "University of Manchester", date: "2015 to 2017", description: "" },
  ],
};
await page.evaluate(async (rick) => {
  const { normalizeProfile } = await import("/src/lib/profile.ts");
  const { saveProfile } = await import("/src/lib/db.ts");
  await saveProfile(normalizeProfile(rick));
}, RICK);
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
