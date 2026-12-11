/**
 * Horaires en direct depuis les bases Firebase des compagnies
 * (même source que les sites aremitiexpress.com et vaearai.com).
 */

import { aremitiShipName } from "@/lib/aremiti-vessel";
import type { Departure } from "@/lib/ferries";
import { tahitiCalendar } from "@/lib/ferry-day-index";
import {
  ferryStatusFromFirebaseCode,
} from "@/lib/ferry-live-status";

const AREMITI_DB =
  "https://aremiti-1d663-default-rtdb.europe-west1.firebasedatabase.app";
const VAEARAI_DB = "https://terevaupiti-default-rtdb.firebaseio.com";

type FirebaseTrip = {
  id?: number;
  origin?: string;
  destination?: string;
  timeBegin?: number;
  dateBegin?: number;
  vessel?: string;
  status?: number;
  day?: number;
};

/**
 * URLs du jour Aremiti. Le segment de jour est lundi = 0 … dimanche = 6,
 * le même index que Vaeara'i (`vaearaiDayIndex`).
 */
export function aremitiDayUrls(now = new Date()): { toMoorea: string; toTahiti: string } {
  const cal = tahitiCalendar(now);
  const root = `${AREMITI_DB}/Calendar/${cal.isoYear}/${cal.isoWeek}`;
  return {
    toMoorea: `${root}/MOZ/${cal.dayIndex}.json`,
    toTahiti: `${root}/PPT/${cal.dayIndex}.json`,
  };
}

/** Vaeara'i range sa semaine dans le même ordre que Aremiti (lundi = 0). */
export function vaearaiDayIndex(now = new Date()): number {
  return tahitiCalendar(now).dayIndex;
}

function formatTimeFR(secondsFromMidnight: number): string {
  const totalMin = Math.floor(secondsFromMidnight / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

function tripToDeparture(
  trip: FirebaseTrip,
  company: string,
  nowMin: number,
): Departure | null {
  if (trip.timeBegin == null) return null;
  if (trip.dateBegin != null && trip.dateBegin < Date.now() - 10 * 60 * 1000) {
    return null;
  }
  const liveStatus = ferryStatusFromFirebaseCode(trip.status);
  if (liveStatus === "cancelled") return null;

  const tripMin = Math.floor(trip.timeBegin / 60);
  if (tripMin < nowMin) return null;

  return {
    time: formatTimeFR(trip.timeBegin),
    company,
    duration: company.includes("Vaeara") ? "50 min" : "30 min",
    minutesUntil: tripMin - nowMin,
    timeMinutes: tripMin,
    liveStatus,
    vessel:
      company === "Aremiti Express"
        ? (aremitiShipName(trip.vessel) ?? undefined)
        : trip.vessel?.trim() || undefined,
  };
}

function collectTrips(node: unknown): FirebaseTrip[] {
  const out: FirebaseTrip[] = [];
  if (!node || typeof node !== "object") return out;

  if (Array.isArray(node)) {
    for (const item of node) {
      if (item && typeof item === "object") {
        if ("timeBegin" in item) out.push(item as FirebaseTrip);
        else out.push(...collectTrips(item));
      }
    }
    return out;
  }

  for (const v of Object.values(node as Record<string, unknown>)) {
    if (v && typeof v === "object" && "timeBegin" in v) {
      out.push(v as FirebaseTrip);
    } else {
      out.push(...collectTrips(v));
    }
  }
  return out;
}

/** `live` : pas de cache (synchro). `cached` : pages ISR, 1 h. */
export type FerryFetchMode = "live" | "cached";

const PAGE_FERRY_REVALIDATE_S = 3600;

function ferryFetchInit(mode: FerryFetchMode): RequestInit {
  if (mode === "cached") {
    return { next: { revalidate: PAGE_FERRY_REVALIDATE_S } };
  }
  return { cache: "no-store" };
}

async function fetchJson<T>(url: string, mode: FerryFetchMode): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...ferryFetchInit(mode),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchAremitiToday(mode: FerryFetchMode): Promise<{
  fromMoorea: Departure[];
  fromTahiti: Departure[];
}> {
  const now = new Date();
  const { nowMin } = tahitiCalendar(now);
  const urls = aremitiDayUrls(now);
  const [toMoorea, toTahiti] = await Promise.all([
    fetchJson<Record<string, FirebaseTrip>>(urls.toMoorea, mode),
    fetchJson<Record<string, FirebaseTrip>>(urls.toTahiti, mode),
  ]);

  const fromTahiti: Departure[] = [];
  const fromMoorea: Departure[] = [];

  for (const trip of collectTrips(toMoorea)) {
    if (trip.origin === "PPT" && trip.destination === "MOZ") {
      const d = tripToDeparture(trip, "Aremiti Express", nowMin);
      if (d) fromTahiti.push(d);
    }
  }
  for (const trip of collectTrips(toTahiti)) {
    if (trip.origin === "MOZ" && trip.destination === "PPT") {
      const d = tripToDeparture(trip, "Aremiti Express", nowMin);
      if (d) fromMoorea.push(d);
    }
  }

  fromTahiti.sort((a, b) => a.minutesUntil - b.minutesUntil);
  fromMoorea.sort((a, b) => a.minutesUntil - b.minutesUntil);
  return { fromMoorea, fromTahiti };
}

async function fetchVaearaiToday(mode: FerryFetchMode): Promise<{
  fromMoorea: Departure[];
  fromTahiti: Departure[];
}> {
  const now = new Date();
  const cal = tahitiCalendar(now);
  const dayIndex = vaearaiDayIndex(now);
  const [mozWeek, pptWeek] = await Promise.all([
    fetchJson<unknown>(`${VAEARAI_DB}/Calendar/${cal.isoYear}/${cal.isoWeek}/MOZ.json`, mode),
    fetchJson<unknown>(`${VAEARAI_DB}/Calendar/${cal.isoYear}/${cal.isoWeek}/PPT.json`, mode),
  ]);

  const mozDay = Array.isArray(mozWeek) ? mozWeek[dayIndex] : null;
  const pptDay = Array.isArray(pptWeek) ? pptWeek[dayIndex] : null;

  const fromTahiti: Departure[] = [];
  const fromMoorea: Departure[] = [];

  for (const trip of collectTrips(mozDay)) {
    if (trip.origin === "PPT" && trip.destination === "MOZ") {
      const d = tripToDeparture(trip, "Vaeara'i", cal.nowMin);
      if (d) fromTahiti.push(d);
    }
  }
  for (const trip of collectTrips(pptDay)) {
    if (trip.origin === "MOZ" && trip.destination === "PPT") {
      const d = tripToDeparture(trip, "Vaeara'i", cal.nowMin);
      if (d) fromMoorea.push(d);
    }
  }

  fromTahiti.sort((a, b) => a.minutesUntil - b.minutesUntil);
  fromMoorea.sort((a, b) => a.minutesUntil - b.minutesUntil);
  return { fromMoorea, fromTahiti };
}

function mergeDepartures(
  lists: { fromMoorea: Departure[]; fromTahiti: Departure[] }[],
): { fromMoorea: Departure[]; fromTahiti: Departure[] } {
  const fromMoorea = lists.flatMap((l) => l.fromMoorea);
  const fromTahiti = lists.flatMap((l) => l.fromTahiti);
  fromMoorea.sort((a, b) => a.minutesUntil - b.minutesUntil);
  fromTahiti.sort((a, b) => a.minutesUntil - b.minutesUntil);
  return { fromMoorea, fromTahiti };
}

/** Horaires du jour : Aremiti + Vaeara'i (Firebase officiel). */
export async function fetchFirebaseDepartures(
  mode: FerryFetchMode = "live",
): Promise<{
  fromMoorea: Departure[];
  fromTahiti: Departure[];
  ok: boolean;
}> {
  const results = await Promise.all([
    fetchAremitiToday(mode),
    fetchVaearaiToday(mode),
  ]);
  const merged = mergeDepartures(results);
  const ok =
    merged.fromMoorea.length > 0 || merged.fromTahiti.length > 0;
  return { ...merged, ok };
}
