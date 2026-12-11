/**
 * Récupère et traite les horaires de ferries Tahiti ↔ Moorea
 * depuis horaires-tahiti.com (JSON agrégé Aremiti + Tauati + Vaeara'i).
 * Copie locale data/ferries-schedules.json en secours si fetch live échoue.
 */

import bundledSchedules from "../../data/ferries-schedules.json";
import { fetchFirebaseDepartures, type FerryFetchMode } from "@/lib/ferry-firebase";
import type { FerryLiveStatus } from "@/lib/ferry-live-status";
import { AREMITI_COMPANY, aremitiOverlayRaw, displayedUpcoming } from "@/lib/aremiti-schedule";
import {
  crossingsForDay,
  ferryCopyStatus,
  tahitiClock,
  type TimedCrossing,
} from "@/lib/ferry-schedule";

export { formatMinutesUntil } from "@/lib/ferry-schedule";

export type Direction = "Tahiti to Moorea" | "Moorea to Tahiti";
export type DayKey =
  | "Lundi"
  | "Mardi"
  | "Mercredi"
  | "Jeudi"
  | "Vendredi"
  | "Samedi"
  | "Dimanche";

export type Departure = {
  time: string;
  company: string;
  duration: string;
  minutesUntil: number;
  /** Minutes depuis minuit, heure de Tahiti. Permet de recalculer `minutesUntil` côté client. */
  timeMinutes?: number;
  liveStatus?: FerryLiveStatus | null;
  vessel?: string;
};

export type NextDepartures = {
  fromMoorea: Departure[];
  fromTahiti: Departure[];
  fetchedAt: string;
  /** Jour Tahiti utilisé pour construire les listes. */
  dayKey?: DayKey;
  /** Date de récupération de la copie de The.json. */
  scheduleUpdatedAt?: string;
  /** Vrai si cette copie a plus de 7 jours. */
  scheduleStale?: boolean;
  source:
    | "compagnies-direct"
    | "horaires-tahiti.com"
    | "horaires-tahiti.com (cache)"
    | "unavailable";
};

const SOURCE_URL = "https://www.horaires-tahiti.com/The.json";

type RawSchedule = {
  company: string;
  direction: Direction;
  durationMinutes?: number;
  schedule: Partial<Record<DayKey, string[]>>;
};

type CompanySchedules = {
  meta?: { dureeTrajet?: string };
  TahitiVersMoorea?: Partial<Record<DayKey, string[]>>;
  MooreaVersTahiti?: Partial<Record<DayKey, string[]>>;
};

type RawData = {
  /** Format actuel (2025+) */
  compagnies?: Record<string, CompanySchedules>;
  /** Ancien format */
  companies?: Array<{
    company?: string;
    direction?: Direction;
    durationMinutes?: number;
    schedule?: Partial<Record<DayKey, string[]>>;
  }>;
};

export type RawFerryData = RawData;

function parseDurationMinutes(raw?: string): number | undefined {
  if (!raw?.trim()) return undefined;
  const m = raw.match(/(\d+)/);
  return m ? Number(m[1]) : undefined;
}

function sanitizeDayTimes(times: string[] | undefined): string[] {
  return (times ?? []).filter(
    (t) =>
      typeof t === "string" &&
      /^\d{1,2}:\d{2}$/.test(t.trim()) &&
      !/pas de rotation/i.test(t),
  );
}

function sanitizeSchedule(
  schedule: Partial<Record<DayKey, string[]>> | undefined,
): Partial<Record<DayKey, string[]>> {
  if (!schedule) return {};
  const out: Partial<Record<DayKey, string[]>> = {};
  for (const [day, times] of Object.entries(schedule)) {
    const clean = sanitizeDayTimes(times);
    if (clean.length > 0) out[day as DayKey] = clean;
  }
  return out;
}

/** Normalise le JSON horaires-tahiti.com (nouveau + ancien format). */
export function normalizeFerrySchedules(raw: RawData | null): RawSchedule[] {
  if (!raw) return [];

  if (raw.compagnies && Object.keys(raw.compagnies).length > 0) {
    const result: RawSchedule[] = [];
    for (const [name, data] of Object.entries(raw.compagnies)) {
      const durationMinutes = parseDurationMinutes(data.meta?.dureeTrajet);
      const tahiti = sanitizeSchedule(data.TahitiVersMoorea);
      const moorea = sanitizeSchedule(data.MooreaVersTahiti);

      if (Object.keys(tahiti).length > 0) {
        result.push({
          company: name,
          direction: "Tahiti to Moorea",
          durationMinutes,
          schedule: tahiti,
        });
      }
      if (Object.keys(moorea).length > 0) {
        result.push({
          company: name,
          direction: "Moorea to Tahiti",
          durationMinutes,
          schedule: moorea,
        });
      }
    }
    return result;
  }

  return (raw.companies ?? [])
    .map((c) => ({
      company: c.company ?? "—",
      direction: c.direction ?? "Tahiti to Moorea",
      durationMinutes: c.durationMinutes,
      schedule: sanitizeSchedule(c.schedule),
    }))
    .filter((c) => Object.keys(c.schedule).length > 0);
}

/**
 * Récupération live depuis horaires-tahiti.com.
 * Depuis un client HTTP (Vercel, curl, Node), Cloudflare répond 403
 * « Just a moment… » (`cf-mitigated: challenge`). Le JSON n'est lisible
 * qu'après le défi, donc ici on retombe sur la copie du dépôt.
 * La mise à jour se fait dans GitHub Actions (`scripts/sync-ferry-schedules.mjs`).
 */
export async function fetchRawFerries(
  mode: FerryFetchMode = "live",
): Promise<RawData | null> {
  try {
    const res = await fetch(SOURCE_URL, {
      ...(mode === "cached"
        ? { next: { revalidate: 3600 } }
        : { cache: "no-store" as const }),
      redirect: "follow",
      headers: {
        Accept: "application/json",
        "User-Agent":
          "MooreaNews/1.0 (+https://mooreanews.com; ferry schedule widget)",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RawData;
    if (!data.compagnies && !data.companies) return null;
    return data;
  } catch {
    return null;
  }
}

function loadBundledFerries(): RawData {
  return bundledSchedules as RawData;
}

function withAremitiShip(rows: Departure[], ships: TimedCrossing[]): Departure[] {
  return rows.map((row) => {
    if (row.company !== AREMITI_COMPANY) return row;
    const ship = ships.find(
      (item) =>
        item.company === row.company &&
        item.time === row.time &&
        item.disruption !== "cancelled",
    );
    if (!ship || ship.companyLabel === row.company) return row;
    return { ...row, vessel: ship.companyLabel };
  });
}

/** Nom affiché : le navire Aremiti quand on le connaît, sinon la compagnie. */
export function departureLabel(departure: Departure): string {
  if (departure.company === AREMITI_COMPANY && departure.vessel) return departure.vessel;
  return departure.company;
}

/**
 * Prochains départs calculés sur le JSON embarqué au build
 * (copie horaires-tahiti.com). Pas d'appel réseau.
 * Le champ `vessel` porte le nom public du navire Aremiti quand on le connaît.
 */
export function getBundledNextDepartures(now: Date = new Date()): NextDepartures {
  const copy = ferryCopyStatus(now);
  const base = computeNextDepartures(
    aremitiOverlayRaw(now),
    "horaires-tahiti.com (cache)",
    now,
  );
  const live = displayedUpcoming(now);
  const today = live.isNextDay
    ? { fromMoorea: [] as TimedCrossing[], fromTahiti: [] as TimedCrossing[] }
    : live;
  return {
    ...base,
    fromMoorea: withAremitiShip(base.fromMoorea, today.fromMoorea),
    fromTahiti: withAremitiShip(base.fromTahiti, today.fromTahiti),
    scheduleUpdatedAt: copy.fetchedAt,
    scheduleStale: copy.stale,
  };
}

/**
 * Recale les départs sur l'heure de Tahiti.
 * `timeMinutes` (minutes depuis minuit) prime sur le décalage du cache :
 * un JSON généré le matin reste juste l'après-midi, tant qu'il contient
 * encore les départs du jour.
 */
export function freshenFerryMinutes(
  data: NextDepartures,
  now: Date = new Date(),
): NextDepartures {
  const clock = tahitiClock(now);
  if (data.dayKey && data.dayKey !== clock.dayKey) {
    return { ...data, fromMoorea: [], fromTahiti: [] };
  }

  const fetched = Date.parse(data.fetchedAt);
  const drift = Number.isFinite(fetched)
    ? Math.floor((now.getTime() - fetched) / 60_000)
    : 0;

  const shift = (rows: Departure[]) =>
    rows
      .map((row) => ({
        ...row,
        minutesUntil:
          typeof row.timeMinutes === "number"
            ? row.timeMinutes - clock.nowMin
            : row.minutesUntil - drift,
      }))
      .filter((row) => row.minutesUntil >= 0);

  return {
    ...data,
    fromMoorea: shift(data.fromMoorea),
    fromTahiti: shift(data.fromTahiti),
  };
}

/** Live d’abord, sinon copie locale (même JSON que horaires-tahiti.com). */
export async function loadFerrySchedules(
  mode: FerryFetchMode = "live",
): Promise<{
  raw: RawData;
  source: NextDepartures["source"];
}> {
  const live = await fetchRawFerries(mode);
  if (live) {
    return { raw: live, source: "horaires-tahiti.com" };
  }
  return {
    raw: loadBundledFerries(),
    source: "horaires-tahiti.com (cache)",
  };
}

/** Prochain départ de chaque compagnie (pour le bandeau). */
export function nextDeparturesPerCompany(departures: Departure[]): Departure[] {
  const byCompany = new Map<string, Departure>();
  for (const d of departures) {
    if (!byCompany.has(d.company)) byCompany.set(d.company, d);
  }
  return [...byCompany.values()].sort(
    (a, b) => a.minutesUntil - b.minutesUntil,
  );
}

export function computeNextDepartures(
  raw: RawData | null,
  source: NextDepartures["source"] = "horaires-tahiti.com",
  now: Date = new Date(),
): NextDepartures {
  const clock = tahitiClock(now);
  const day = crossingsForDay(raw, clock.dayKey);
  const toDeparture = (row: (typeof day.fromMoorea)[number]): Departure => ({
    time: row.time,
    company: row.company,
    duration: row.duration,
    minutesUntil: row.timeMinutes - clock.nowMin,
    timeMinutes: row.timeMinutes,
  });
  const fromMoorea = day.fromMoorea
    .filter((row) => row.timeMinutes >= clock.nowMin)
    .map(toDeparture);
  const fromTahiti = day.fromTahiti
    .filter((row) => row.timeMinutes >= clock.nowMin)
    .map(toDeparture);

  if (fromMoorea.length === 0 && fromTahiti.length === 0) {
    return {
      fromMoorea: [],
      fromTahiti: [],
      fetchedAt: now.toISOString(),
      source: "unavailable",
      dayKey: clock.dayKey,
    };
  }

  return {
    fromMoorea,
    fromTahiti,
    fetchedAt: now.toISOString(),
    source,
    dayKey: clock.dayKey,
  };
}

function tauatiOnlyRaw(raw: RawData): RawData {
  const tauati = raw.compagnies?.["Tauati Ferry"];
  if (!tauati) return { compagnies: {} };
  return { compagnies: { "Tauati Ferry": tauati } };
}

function mergeSortedDepartures(
  ...lists: Departure[][]
): Departure[] {
  return lists.flat().sort((a, b) => a.minutesUntil - b.minutesUntil);
}

/**
 * Horaires du jour : Aremiti + Vaeara'i (Firebase officiel) + Tauati (horaires-tahiti).
 * Secours : JSON horaires-tahiti.com complet (cache local inclus).
 */
export async function getNextDepartures(
  mode: FerryFetchMode = "live",
): Promise<NextDepartures> {
  const [firebase, { raw, source: jsonSource }] = await Promise.all([
    fetchFirebaseDepartures(mode),
    loadFerrySchedules(mode),
  ]);

  if (firebase.ok) {
    const tauati = computeNextDepartures(
      tauatiOnlyRaw(raw),
      jsonSource === "horaires-tahiti.com (cache)"
        ? "horaires-tahiti.com (cache)"
        : "horaires-tahiti.com",
    );
    const fromMoorea = mergeSortedDepartures(
      firebase.fromMoorea,
      tauati.fromMoorea,
    );
    const fromTahiti = mergeSortedDepartures(
      firebase.fromTahiti,
      tauati.fromTahiti,
    );
    if (fromMoorea.length > 0 || fromTahiti.length > 0) {
      return {
        fromMoorea,
        fromTahiti,
        fetchedAt: new Date().toISOString(),
        source: "compagnies-direct",
      };
    }
  }

  return computeNextDepartures(raw, jsonSource);
}
