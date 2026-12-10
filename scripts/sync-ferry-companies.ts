/**
 * Copie locale des horaires et annonces ferry.
 * Lancé par le cron GitHub quotidien, pas par une fonction Vercel.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FERRY_COMPANY_IDS,
  asSnapshot,
  loadCompanyBlocks,
  mergeSnapshot,
} from "../src/lib/ferry-companies.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const jsonPath = resolve(root, "data/ferry-companies.json");

const previous = existsSync(jsonPath)
  ? asSnapshot(JSON.parse(readFileSync(jsonPath, "utf8")))
  : { generatedAt: "", companies: {} };

let updates: Awaited<ReturnType<typeof loadCompanyBlocks>> = {};
try {
  updates = await loadCompanyBlocks(new Date());
} catch (error) {
  console.error(error);
  if (Object.keys(previous.companies).length === 0) process.exit(1);
  console.warn("erreur de lecture, copie précédente conservée");
  process.exit(0);
}
const failed = FERRY_COMPANY_IDS.filter((id) => !updates[id]);
if (failed.length > 0) {
  console.warn(`conservation de la copie précédente pour : ${failed.join(", ")}`);
}
if (
  Object.keys(updates).length === 0 &&
  Object.keys(previous.companies).length === 0
) {
  console.error("aucune compagnie lue, et pas de copie précédente");
  process.exit(1);
}

const next = mergeSnapshot(previous, updates, new Date().toISOString());
writeFileSync(jsonPath, `${JSON.stringify(next, null, 2)}\n`);
console.log(`écrit ${jsonPath}`);
for (const id of FERRY_COMPANY_IDS) {
  const block = next.companies[id];
  if (!block) {
    console.log(`- ${id} : absent`);
    continue;
  }
  const refreshed = Boolean(updates[id]);
  console.log(
    `- ${block.name} : ${refreshed ? "relu" : "copie conservée"} ${block.fetchedAt}`,
  );
}
