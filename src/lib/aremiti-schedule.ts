/**
 * Horaires Aremiti Express lus dans la copie Firebase
 * (data/aremiti-schedules.json), mise à jour par le cron GitHub.
 * Tauati Ferry et Vaeara'i restent sur la copie horaires-tahiti.com.
 * Si la semaine demandée n'est pas dans la copie Aremiti, repli sur cette copie.
 */

import bundledSchedules from "../../data/ferries-schedules.json";
import aremitiFile from "../../data/aremiti-schedules.json";
import {
  DAY_KEYS,
  crossingsForDay,
  ferryCopyStatus,
  tahitiClock,
  type Crossing,
  type DayKey,
  type DaySchedule,
  type Direction,
  type FerryScheduleRaw,
  type TimedCrossing,
  type UpcomingFerries,
} from "@/lib/ferry-schedule";
import { nextTahitiNoon, tahitiCalendar } from "@/lib/ferry-day-index";
import { aremitiShipName } from "@/lib/aremiti-vessel";
import { ferryStatusFromFirebaseCode } from "@/lib/ferry-live-status";

export const AREMITI_COMPANY = "Aremiti Express";

export type AremitiTrip = {
  time: string;
  status: number | null;
  /** Nom public du navire : « Aremiti 5 » ou « Aremiti 6 ». */
  vessel?: string;
};

export type AremitiDayFile = {
  date: string;
  TahitiVersMoorea: AremitiTrip[];
  MooreaVersTahiti: AremitiTrip[];
};

export type AremitiSnapshot = {
  ok: boolean;
  source: string;
  fetchedAt: string;
  anchorWeek: string | null;
  weeks: Partial<Record<string, Partial<Record<DayKey, AremitiDayFile>>>>;
  error?: string;
};

export type AremitiSource = "firebase" | "horaires-tahiti";

export type DisplayDay = DaySchedule & { dateLabel?: string };

export type FerrySourceNoteModel = {
  stale: boolean;
  label: string;
  aremiti: AremitiSource;
};

const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const bundled = bundledSchedules as FerryScheduleRaw;

function isDayKey(value: string): value is DayKey {
  return (DAY_KEYS as readonly string[]).includes(value);
}

function isTrip(value: unknown): value is AremitiTrip {
  if (!value || typeof value !== "object") return false;
  const trip = value as AremitiTrip;
  return typeof trip.time === "string";
}

function readTrip(value: AremitiTrip): AremitiTrip {
  const trip: AremitiTrip = {
    time: value.time,
    status: typeof value.status === "number" ? value.status : null,
  };
  const vessel = aremitiShipName(value.vessel);
  if (vessel) trip.vessel = vessel;
  return trip;
}

function normalizeSnapshot(value: unknown): AremitiSnapshot {
  const empty: AremitiSnapshot = {
    ok: false,
    source: "",
    fetchedAt: "",
    anchorWeek: null,
    weeks: {},
  };
  if (!value || typeof value !== "object") return empty;
  const raw = value as AremitiSnapshot;
  const weeks: AremitiSnapshot["weeks"] = {};
  if (raw.weeks && typeof raw.weeks === "object") {
    for (const [key, week] of Object.entries(raw.weeks)) {
      if (!week || typeof week !== "object") continue;
      const days: Partial<Record<DayKey, AremitiDayFile>> = {};
      for (const [day, file] of Object.entries(week)) {
        if (!isDayKey(day) || !file || typeof file !== "object") continue;
        days[day] = {
          date: typeof file.date === "string" ? file.date : "",
          TahitiVersMoorea: (file.TahitiVersMoorea ?? []).filter(isTrip).map(readTrip),
          MooreaVersTahiti: (file.MooreaVersTahiti ?? []).filter(isTrip).map(readTrip),
        };
      }
      weeks[key] = days;
    }
  }
  return {
    ok: raw.ok === true,
    source: typeof raw.source === "string" ? raw.source : "",
    fetchedAt: typeof raw.fetchedAt === "string" ? raw.fetchedAt : "",
    anchorWeek: typeof raw.anchorWeek === "string" ? raw.anchorWeek : null,
    weeks,
    error: typeof raw.error === "string" ? raw.error : undefined,
  };
}

const storedSnapshot = normalizeSnapshot(aremitiFile);

export function readAremitiSnapshot(): AremitiSnapshot {
  return storedSnapshot;
}

function clock(value: string): { time: string; timeMinutes: number } | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return {
    time: `${String(hour).padStart(2, "0")}h${String(minute).padStart(2, "0")}`,
    timeMinutes: hour * 60 + minute,
  };
}

function disruptionOf(
  status: number | null | undefined,
): Crossing["disruption"] | undefined {
  const live = ferryStatusFromFirebaseCode(status ?? undefined);
  switch (live) {
    case null:
    case "on_time":
      return undefined;
    case "cancelled":
    case "delayed":
    case "boarding":
      return live;
    default: {
      const exhaustive: never = live;
      return exhaustive;
    }
  }
}

function aremitiDuration(raw: FerryScheduleRaw): string {
  const text = raw.compagnies?.[AREMITI_COMPANY]?.meta?.dureeTrajet?.trim();
  if (text && !/pas de rotation/i.test(text)) return text;
  return "25-30 min";
}

function toAremitiCrossing(
  trip: AremitiTrip,
  direction: Direction,
  duration: string,
): Crossing | null {
  const parsed = clock(trip.time);
  if (!parsed) return null;
  const ship = aremitiShipName(trip.vessel);
  return {
    ...parsed,
    company: AREMITI_COMPANY,
    companyLabel: ship ?? AREMITI_COMPANY,
    duration,
    direction,
    disruption: disruptionOf(trip.status),
  };
}

function byTime(a: Crossing, b: Crossing): number {
  return (
    a.timeMinutes - b.timeMinutes || a.companyLabel.localeCompare(b.companyLabel, "fr")
  );
}

function frenchDayMonth(ymd: string): string | undefined {
  const match = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

function longDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Pacific/Tahiti",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(parsed));
}

export function weekFromSnapshot(
  weekKey: string | null,
  snapshot: AremitiSnapshot,
  raw: FerryScheduleRaw,
): { days: DisplayDay[]; source: AremitiSource } {
  const week = weekKey && snapshot.ok ? snapshot.weeks[weekKey] : undefined;
  if (!week) {
    return {
      source: "horaires-tahiti",
      days: DAY_KEYS.map((dayKey) => ({ dayKey, ...crossingsForDay(raw, dayKey) })),
    };
  }

  const duration = aremitiDuration(raw);
  const days = DAY_KEYS.map((dayKey) => {
    const base = crossingsForDay(raw, dayKey);
    const day = week[dayKey];
    const fromTahiti = base.fromTahiti.filter((row) => row.company !== AREMITI_COMPANY);
    const fromMoorea = base.fromMoorea.filter((row) => row.company !== AREMITI_COMPANY);
    for (const trip of day?.TahitiVersMoorea ?? []) {
      const row = toAremitiCrossing(trip, "Tahiti to Moorea", duration);
      if (row) fromTahiti.push(row);
    }
    for (const trip of day?.MooreaVersTahiti ?? []) {
      const row = toAremitiCrossing(trip, "Moorea to Tahiti", duration);
      if (row) fromMoorea.push(row);
    }
    fromTahiti.sort(byTime);
    fromMoorea.sort(byTime);
    const dateLabel = day?.date ? frenchDayMonth(day.date) : undefined;
    return { dayKey, dateLabel, fromTahiti, fromMoorea };
  });
  return { source: "firebase", days };
}

export function displayedWeekAnchor(
  snapshot: AremitiSnapshot = storedSnapshot,
  raw: FerryScheduleRaw = bundled,
): DisplayDay[] {
  return weekFromSnapshot(snapshot.anchorWeek, snapshot, raw).days;
}

export function displayedWeek(
  now: Date,
  snapshot: AremitiSnapshot = storedSnapshot,
  raw: FerryScheduleRaw = bundled,
): DisplayDay[] {
  return weekFromSnapshot(tahitiCalendar(now).weekKey, snapshot, raw).days;
}

function daySlice(
  now: Date,
  snapshot: AremitiSnapshot,
  raw: FerryScheduleRaw,
): { fromMoorea: Crossing[]; fromTahiti: Crossing[] } {
  const clock = tahitiClock(now);
  const day = weekFromSnapshot(tahitiCalendar(now).weekKey, snapshot, raw).days.find(
    (item) => item.dayKey === clock.dayKey,
  );
  return {
    fromMoorea: day?.fromMoorea ?? [],
    fromTahiti: day?.fromTahiti ?? [],
  };
}

function relative(rows: Crossing[], nowMin: number, extra = 0): TimedCrossing[] {
  return rows
    .map((row) => ({ ...row, minutesUntil: row.timeMinutes + extra - nowMin }))
    .filter((row) => row.minutesUntil >= 0);
}

export function displayedUpcoming(
  now: Date,
  snapshot: AremitiSnapshot = storedSnapshot,
  raw: FerryScheduleRaw = bundled,
): UpcomingFerries {
  const clock = tahitiClock(now);
  const today = daySlice(now, snapshot, raw);
  const fromMoorea = relative(today.fromMoorea, clock.nowMin);
  const fromTahiti = relative(today.fromTahiti, clock.nowMin);
  if (fromMoorea.length > 0 || fromTahiti.length > 0) {
    return {
      calendarDay: clock.dayKey,
      dayKey: clock.dayKey,
      nowMin: clock.nowMin,
      fromMoorea,
      fromTahiti,
      isNextDay: false,
    };
  }

  const tomorrow = nextTahitiNoon(now);
  const tomorrowClock = tahitiClock(tomorrow);
  const next = daySlice(tomorrow, snapshot, raw);
  return {
    calendarDay: clock.dayKey,
    dayKey: tomorrowClock.dayKey,
    nowMin: clock.nowMin,
    fromMoorea: relative(next.fromMoorea, clock.nowMin, 24 * 60),
    fromTahiti: relative(next.fromTahiti, clock.nowMin, 24 * 60),
    isNextDay: true,
  };
}

/** Grille brute de la semaine civile de Tahiti, Aremiti remplacé, annulations ôtées. */
export function aremitiOverlayRaw(
  now: Date,
  snapshot: AremitiSnapshot = storedSnapshot,
  raw: FerryScheduleRaw = bundled,
): FerryScheduleRaw {
  const weekKey = tahitiCalendar(now).weekKey;
  const week = snapshot.ok ? snapshot.weeks[weekKey] : undefined;
  if (!week || !raw.compagnies?.[AREMITI_COMPANY]) return raw;

  const next = structuredClone(raw);
  const company = next.compagnies?.[AREMITI_COMPANY];
  if (!company) return next;

  const tahiti: Partial<Record<DayKey, string[]>> = {};
  const moorea: Partial<Record<DayKey, string[]>> = {};
  for (const dayKey of DAY_KEYS) {
    const day = week[dayKey];
    tahiti[dayKey] = (day?.TahitiVersMoorea ?? [])
      .filter((trip) => disruptionOf(trip.status) !== "cancelled")
      .map((trip) => trip.time);
    moorea[dayKey] = (day?.MooreaVersTahiti ?? [])
      .filter((trip) => disruptionOf(trip.status) !== "cancelled")
      .map((trip) => trip.time);
  }
  company.TahitiVersMoorea = tahiti;
  company.MooreaVersTahiti = moorea;
  return next;
}

export function ferrySourceNote(
  now?: Date,
  snapshot: AremitiSnapshot = storedSnapshot,
): FerrySourceNoteModel {
  const weekKey = now ? tahitiCalendar(now).weekKey : snapshot.anchorWeek;
  const aremiti: AremitiSource =
    snapshot.ok && weekKey && snapshot.weeks[weekKey] ? "firebase" : "horaires-tahiti";
  const copy = ferryCopyStatus(now);
  const tahitiWhen = longDate(copy.fetchedAt);
  const aremitiWhen = longDate(snapshot.fetchedAt);
  const fetched = Date.parse(snapshot.fetchedAt);
  const aremitiStale =
    aremiti === "firebase" &&
    (!Number.isFinite(fetched) || (now ?? new Date()).getTime() - fetched > STALE_AFTER_MS);

  const aremitiSentence =
    aremiti === "firebase"
      ? `Aremiti Express : base Aremiti, relevé le ${aremitiWhen}.${
          aremitiStale ? " Ce relevé a plus de 7 jours." : ""
        }`
      : `Aremiti Express : base Aremiti injoignable, repli sur horaires-tahiti.com, relevé le ${tahitiWhen}.`;
  const others = `Tauati Ferry et Vaeara'i : horaires-tahiti.com, relevé le ${tahitiWhen}.${
    copy.stale ? " Cette copie a plus de 7 jours." : ""
  }`;

  return {
    aremiti,
    stale: copy.stale || aremitiStale,
    label: `${aremitiSentence} ${others}`,
  };
}
