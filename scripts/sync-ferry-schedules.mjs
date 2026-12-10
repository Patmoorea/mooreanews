/**
 * Met à jour data/ferries-schedules.json depuis horaires-tahiti.com/The.json.
 * À lancer depuis GitHub Actions (pas une fonction Vercel).
 *
 * Node fetch reçoit HTTP 403 « Just a moment… » (Cloudflare, cf-mitigated: challenge).
 * Un navigateur réel obtient le JSON. Le script tente fetch, puis Chrome.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE_URL = "https://www.horaires-tahiti.com/The.json";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const JSON_PATH = resolve(ROOT, "data/ferries-schedules.json");
const META_PATH = resolve(ROOT, "data/ferries-schedules.meta.json");
const UA = "MooreaNews/1.0 (+https://mooreanews.com; ferry schedule widget)";

function isSchedule(value) {
  return Boolean(value && typeof value === "object" && value.compagnies);
}

async function viaFetch() {
  const res = await fetch(SOURCE_URL, {
    headers: { Accept: "application/json", "User-Agent": UA },
  });
  const text = await res.text();
  const json = text.trim().startsWith("{") ? JSON.parse(text) : null;
  return {
    via: "fetch",
    status: res.status,
    cf: res.headers.get("cf-mitigated"),
    title: (text.match(/<title>([^<]+)/) || [])[1] ?? null,
    json: isSchedule(json) ? json : null,
  };
}

function viaChrome() {
  const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome-stable";
  const puppeteerCore =
    process.env.PUPPETEER_CORE || "/tmp/pptr/node_modules/puppeteer-core";
  const out = "/tmp/the-json-sync.txt";
  const helper = "/tmp/sync-ferry-chrome.cjs";
  writeFileSync(
    helper,
    `const puppeteer = require(${JSON.stringify(puppeteerCore)});
const fs = require("fs");
(async () => {
  const browser = await puppeteer.launch({
    executablePath: ${JSON.stringify(chrome)},
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
  const res = await page.goto(${JSON.stringify(SOURCE_URL)}, {
    waitUntil: "networkidle0",
    timeout: 60000,
  });
  await page.waitForFunction(() => (document.body.innerText || "").trim().startsWith("{"), { timeout: 20000 }).catch(() => {});
  const text = await page.evaluate(() => document.body.innerText);
  fs.writeFileSync(${JSON.stringify(out)}, JSON.stringify({ status: res && res.status(), text }));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
`,
  );
  const run = spawnSync(process.execPath, [helper], { encoding: "utf8" });
  if (run.status !== 0) {
    throw new Error(run.stderr || run.stdout || "chrome a échoué");
  }
  const saved = JSON.parse(readFileSync(out, "utf8"));
  const json = saved.text.trim().startsWith("{") ? JSON.parse(saved.text) : null;
  return { via: "chrome", status: saved.status, json: isSchedule(json) ? json : null };
}

const fetched = await viaFetch();
console.log(
  `fetch HTTP ${fetched.status} cf=${fetched.cf ?? "-"} title=${fetched.title ?? "-"} json=${Boolean(fetched.json)}`,
);
const result = fetched.json ? fetched : viaChrome();
if (!result.json) {
  console.error("The.json illisible");
  process.exit(1);
}
console.log(`ok via ${result.via}`);

const body = `${JSON.stringify(result.json, null, 2)}\n`;
writeFileSync(JSON_PATH, body);
const meta = {
  source: SOURCE_URL,
  fetchedAt: new Date().toISOString(),
  via: result.via,
};
mkdirSync(dirname(META_PATH), { recursive: true });
writeFileSync(META_PATH, `${JSON.stringify(meta, null, 2)}\n`);
console.log(`écrit ${JSON_PATH}`);
console.log(`écrit ${META_PATH} ${meta.fetchedAt}`);

const { writeAremitiSnapshot } = await import("./sync-aremiti-schedules.mjs");
await writeAremitiSnapshot();
