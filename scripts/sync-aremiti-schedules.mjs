/**
 * Copie la semaine Aremiti (et la suivante) depuis Firebase.
 * Lancé par scripts/sync-ferry-schedules.mjs, pas par une fonction Vercel.
 *
 * Le jour n'est pas pris dans l'index du tableau : chaque trajet est rangé
 * selon dateBegin en heure de Tahiti. L'index Firebase est lundi = 0 …
 * dimanche = 6 (vérifié le 10/12/2026 : clé 3 = jeudi).
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AREMITI_DB =
  "https://aremiti-1d663-default-rtdb.europe-west1.firebasedatabase.app";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_PATH = resolve(ROOT, "data/aremiti-schedules.json");

const DAY_KEYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const WEEKDAY_FR = {
  Mon: "Lundi",
  Tue: "Mardi",
  Wed: "Mercredi",
  Thu: "Jeudi",
  Fri: "Vendredi",
  Sat: "Samedi",
  Sun: "Dimanche",
};
const WEEKDAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function partsOf(now, options) {
  return new Intl.DateTimeFormat("en-US", options).formatToParts(now);
}

function part(parts, type) {
  return parts.find((item) => item.type === type)?.value ?? "";
}

function tahitiYmd(now) {
  const bits = partsOf(now, {
    timeZone: "Pacific/Tahiti",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const weekday = part(bits, "weekday").slice(0, 3);
  const year = Number(part(bits, "year"));
  const month = Number(part(bits, "month"));
  const day = Number(part(bits, "day"));
  const iso = isoWeekOf(year, month, day);
  return {
    year,
    month,
    day,
    dayIndex: WEEKDAY_INDEX[weekday],
    isoYear: iso.isoYear,
    isoWeek: iso.isoWeek,
    weekKey: `${iso.isoYear}-W${String(iso.isoWeek).padStart(2, "0")}`,
  };
}

function isoWeekOf(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { isoYear, isoWeek };
}

function addDays(cal, delta) {
  const date = new Date(Date.UTC(cal.year, cal.month - 1, cal.day + delta, 22));
  return tahitiYmd(date);
}

function stamp(ms) {
  const bits = partsOf(new Date(ms), {
    timeZone: "Pacific/Tahiti",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  let hour = Number(part(bits, "hour"));
  if (!Number.isFinite(hour) || hour === 24) hour = 0;
  const minute = Number(part(bits, "minute"));
  const weekday = part(bits, "weekday").slice(0, 3);
  return {
    date: `${part(bits, "year")}-${part(bits, "month")}-${part(bits, "day")}`,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    dayKey: WEEKDAY_FR[weekday],
  };
}

function collectTrips(node, acc = []) {
  if (!node || typeof node !== "object") return acc;
  if (Array.isArray(node)) {
    for (const item of node) collectTrips(item, acc);
    return acc;
  }
  if ("dateBegin" in node || "timeBegin" in node) {
    acc.push(node);
    return acc;
  }
  for (const value of Object.values(node)) collectTrips(value, acc);
  return acc;
}

function emptyWeek(isoYear, isoWeek) {
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1) + (isoWeek - 1) * 7);
  const days = {};
  DAY_KEYS.forEach((key, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + index);
    days[key] = {
      date: date.toISOString().slice(0, 10),
      TahitiVersMoorea: [],
      MooreaVersTahiti: [],
    };
  });
  return days;
}

/** Même règle que src/lib/aremiti-vessel.ts et aremitiexpress.com. */
function aremitiShipName(vessel) {
  if (typeof vessel !== "string") return undefined;
  const text = vessel.trim();
  if (!text) return undefined;
  return text.includes("Aremiti 6") ? "Aremiti 6" : "Aremiti 5";
}

function pushTrip(days, trip, direction) {
  if (typeof trip.dateBegin !== "number") return false;
  const when = stamp(trip.dateBegin);
  const day = Object.values(days).find((item) => item.date === when.date);
  if (!day || when.dayKey == null) return false;
  const status = typeof trip.status === "number" ? trip.status : null;
  const row = { time: when.time, status };
  const vessel = aremitiShipName(trip.vessel);
  if (vessel) row.vessel = vessel;
  day[direction].push(row);
  return true;
}

async function fetchWeek(isoYear, isoWeek) {
  const root = `${AREMITI_DB}/Calendar/${isoYear}/${isoWeek}`;
  const [mozRes, pptRes] = await Promise.all([
    fetch(`${root}/MOZ.json`, { headers: { Accept: "application/json" } }),
    fetch(`${root}/PPT.json`, { headers: { Accept: "application/json" } }),
  ]);
  if (!mozRes.ok || !pptRes.ok) {
    throw new Error(`HTTP MOZ ${mozRes.status} / PPT ${pptRes.status} (${isoYear}-W${isoWeek})`);
  }
  const moz = await mozRes.json();
  const ppt = await pptRes.json();
  if (!Array.isArray(moz) || !Array.isArray(ppt)) {
    throw new Error(`structure inattendue ${isoYear}-W${isoWeek}`);
  }
  const days = emptyWeek(isoYear, isoWeek);
  let kept = 0;
  let skipped = 0;
  for (const trip of collectTrips(moz)) {
    if (trip.origin === "PPT" && trip.destination === "MOZ" && pushTrip(days, trip, "TahitiVersMoorea")) {
      kept += 1;
    } else skipped += 1;
  }
  for (const trip of collectTrips(ppt)) {
    if (trip.origin === "MOZ" && trip.destination === "PPT" && pushTrip(days, trip, "MooreaVersTahiti")) {
      kept += 1;
    } else skipped += 1;
  }
  for (const day of Object.values(days)) {
    day.TahitiVersMoorea.sort((a, b) => a.time.localeCompare(b.time));
    day.MooreaVersTahiti.sort((a, b) => a.time.localeCompare(b.time));
  }
  console.log(
    `Aremiti ${isoYear}-W${String(isoWeek).padStart(2, "0")} : ${kept} trajets, ${skipped} ignorés`,
  );
  return days;
}

function assertCalendar() {
  const thursday = tahitiYmd(new Date("2026-12-10T17:48:00.000Z"));
  if (thursday.weekKey !== "2026-W50" || thursday.dayIndex !== 3 || thursday.day !== 10) {
    throw new Error(
      `calendrier Tahiti inattendu ${thursday.weekKey} index ${thursday.dayIndex} jour ${thursday.day}`,
    );
  }
}

export async function writeAremitiSnapshot() {
  const now = new Date();
  try {
    assertCalendar();
    const current = tahitiYmd(now);
    const next = addDays(current, 7);
    const weeks = { [current.weekKey]: await fetchWeek(current.isoYear, current.isoWeek) };
    try {
      weeks[next.weekKey] = await fetchWeek(next.isoYear, next.isoWeek);
    } catch (error) {
      console.warn(`semaine suivante non lue : ${error instanceof Error ? error.message : error}`);
    }
    const body = {
      ok: true,
      source: AREMITI_DB,
      fetchedAt: now.toISOString(),
      anchorWeek: current.weekKey,
      weeks,
    };
    writeFileSync(OUT_PATH, `${JSON.stringify(body, null, 2)}\n`);
    console.log(`écrit ${OUT_PATH} ancre ${current.weekKey}`);
    return body;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const body = {
      ok: false,
      source: AREMITI_DB,
      fetchedAt: now.toISOString(),
      anchorWeek: null,
      weeks: {},
      error: message,
    };
    writeFileSync(OUT_PATH, `${JSON.stringify(body, null, 2)}\n`);
    console.error(`Aremiti injoignable, repli horaires-tahiti.com : ${message}`);
    return body;
  }
}

const invoked = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (invoked === import.meta.url) {
  await writeAremitiSnapshot();
}
