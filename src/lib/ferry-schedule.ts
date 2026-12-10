/**
 * Grille horaire Tahiti ↔ Moorea, lue depuis la copie locale
 * (data/ferries-schedules.json). Aucun appel réseau : l'heure affichée
 * se calcule sur l'horloge Pacific/Tahiti du navigateur ou du test.
 */

import bundledSchedules from "../../data/ferries-schedules.json";
import scheduleMeta from "../../data/ferries-schedules.meta.json";

export type Direction = "Tahiti to Moorea" | "Moorea to Tahiti";

export type DayKey =
  | "Lundi"
  | "Mardi"
  | "Mercredi"
  | "Jeudi"
  | "Vendredi"
  | "Samedi"
  | "Dimanche";

export const DAY_KEYS: readonly DayKey[] = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];

const WEEKDAY_FROM_EN: Record<string, DayKey> = {
  Mon: "Lundi",
  Tue: "Mardi",
  Wed: "Mercredi",
  Thu: "Jeudi",
  Fri: "Vendredi",
  Sat: "Samedi",
  Sun: "Dimanche",
};

export type FerryScheduleRaw = {
  compagnies?: Record<
    string,
    {
      meta?: { dureeTrajet?: string };
      TahitiVersMoorea?: Partial<Record<DayKey, string[]>>;
      MooreaVersTahiti?: Partial<Record<DayKey, string[]>>;
    }
  >;
  companies?: Array<{
    company?: string;
    direction?: Direction;
    durationMinutes?: number;
    schedule?: Partial<Record<DayKey, string[]>>;
  }>;
};

export type Crossing = {
  time: string;
  timeMinutes: number;
  company: string;
  companyLabel: string;
  duration: string;
  direction: Direction;
  /** Uniquement si la base Aremiti indique une annulation, un retard ou un embarquement. */
  disruption?: "cancelled" | "delayed" | "boarding";
};

export type TimedCrossing = Crossing & { minutesUntil: number };

export type DaySchedule = {
  dayKey: DayKey;
  fromMoorea: Crossing[];
  fromTahiti: Crossing[];
};

export type TahitiClock = {
  nowMin: number;
  dayKey: DayKey;
};

export type UpcomingFerries = {
  /** Jour civil à Tahiti, même si les départs affichés sont ceux du lendemain. */
  calendarDay: DayKey;
  /** Jour des listes `fromMoorea` / `fromTahiti`. */
  dayKey: DayKey;
  nowMin: number;
  fromMoorea: TimedCrossing[];
  fromTahiti: TimedCrossing[];
  isNextDay: boolean;
};

export function tahitiClock(now: Date = new Date()): TahitiClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Pacific/Tahiti",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  let hour = Number(get("hour"));
  const minute = Number(get("minute"));
  if (!Number.isFinite(hour) || hour === 24) hour = 0;
  const safeMinute = Number.isFinite(minute) ? minute : 0;
  const weekday = get("weekday").slice(0, 3);
  const dayKey = WEEKDAY_FROM_EN[weekday] ?? "Lundi";

  return { nowMin: hour * 60 + safeMinute, dayKey };
}

export function nextDayKey(day: DayKey): DayKey {
  const index = DAY_KEYS.indexOf(day);
  return DAY_KEYS[(index + 1) % DAY_KEYS.length] ?? "Lundi";
}

/** Nom tel qu'il figure dans horaires-tahiti.com, sans réécriture. */
export function companyLabel(name: string): string {
  return name;
}

export function directionTitle(direction: Direction): string {
  switch (direction) {
    case "Tahiti to Moorea":
      return "Papeete → Moorea";
    case "Moorea to Tahiti":
      return "Moorea → Papeete";
    default: {
      const exhaustive: never = direction;
      return exhaustive;
    }
  }
}

export function formatMinutesUntil(min: number): string {
  if (min < 0) return "Parti";
  if (min === 0) return "Maintenant";
  if (min < 60) return `dans ${min} min`;
  const hours = Math.floor(min / 60);
  const minutes = min % 60;
  return minutes === 0
    ? `dans ${hours}h`
    : `dans ${hours}h${String(minutes).padStart(2, "0")}`;
}

function timeToMinutes(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function formatTimeFR(totalMinutes: number): string {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, "0")}h${String(minute).padStart(2, "0")}`;
}

function durationLabel(raw?: string, minutes?: number): string {
  const text = raw?.trim();
  if (text && !/pas de rotation/i.test(text)) return text;
  if (minutes && minutes > 0) return `${minutes} min`;
  return "30 min";
}

function pushCrossing(
  target: Crossing[],
  time: string,
  company: string,
  duration: string,
  direction: Direction,
) {
  const timeMinutes = timeToMinutes(time);
  if (timeMinutes == null) return;
  target.push({
    time: formatTimeFR(timeMinutes),
    timeMinutes,
    company,
    companyLabel: companyLabel(company),
    duration,
    direction,
  });
}

export function crossingsForDay(
  raw: FerryScheduleRaw | null,
  dayKey: DayKey,
): { fromMoorea: Crossing[]; fromTahiti: Crossing[] } {
  const fromMoorea: Crossing[] = [];
  const fromTahiti: Crossing[] = [];
  if (!raw) return { fromMoorea, fromTahiti };

  if (raw.compagnies && Object.keys(raw.compagnies).length > 0) {
    for (const [name, data] of Object.entries(raw.compagnies)) {
      const duration = durationLabel(data.meta?.dureeTrajet);
      for (const time of data.TahitiVersMoorea?.[dayKey] ?? []) {
        pushCrossing(fromTahiti, time, name, duration, "Tahiti to Moorea");
      }
      for (const time of data.MooreaVersTahiti?.[dayKey] ?? []) {
        pushCrossing(fromMoorea, time, name, duration, "Moorea to Tahiti");
      }
    }
  } else {
    for (const company of raw.companies ?? []) {
      const name = company.company ?? "Ferry";
      const duration = durationLabel(undefined, company.durationMinutes);
      const direction = company.direction ?? "Tahiti to Moorea";
      const target = direction === "Moorea to Tahiti" ? fromMoorea : fromTahiti;
      for (const time of company.schedule?.[dayKey] ?? []) {
        pushCrossing(target, time, name, duration, direction);
      }
    }
  }

  const byTime = (a: Crossing, b: Crossing) =>
    a.timeMinutes - b.timeMinutes ||
    a.companyLabel.localeCompare(b.companyLabel, "fr");
  fromMoorea.sort(byTime);
  fromTahiti.sort(byTime);
  return { fromMoorea, fromTahiti };
}

export function weekSchedule(
  raw: FerryScheduleRaw = bundledSchedules as FerryScheduleRaw,
): DaySchedule[] {
  return DAY_KEYS.map((dayKey) => ({
    dayKey,
    ...crossingsForDay(raw, dayKey),
  }));
}

export function scheduleCompanies(
  raw: FerryScheduleRaw = bundledSchedules as FerryScheduleRaw,
): string[] {
  const names = new Set<string>();
  for (const day of weekSchedule(raw)) {
    for (const row of [...day.fromMoorea, ...day.fromTahiti]) {
      names.add(row.companyLabel);
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b, "fr"));
}

function withRelative(rows: Crossing[], nowMin: number, extraMinutes = 0): TimedCrossing[] {
  return rows
    .map((row) => ({
      ...row,
      minutesUntil: row.timeMinutes + extraMinutes - nowMin,
    }))
    .filter((row) => row.minutesUntil >= 0);
}

/** Départs encore à venir. Si la journée est finie, ceux du lendemain. */
export function upcomingForClock(
  clock: TahitiClock,
  raw: FerryScheduleRaw = bundledSchedules as FerryScheduleRaw,
): UpcomingFerries {
  const today = crossingsForDay(raw, clock.dayKey);
  const fromMoorea = withRelative(today.fromMoorea, clock.nowMin);
  const fromTahiti = withRelative(today.fromTahiti, clock.nowMin);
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

  const tomorrowKey = nextDayKey(clock.dayKey);
  const tomorrow = crossingsForDay(raw, tomorrowKey);
  return {
    calendarDay: clock.dayKey,
    dayKey: tomorrowKey,
    nowMin: clock.nowMin,
    fromMoorea: withRelative(tomorrow.fromMoorea, clock.nowMin, 24 * 60),
    fromTahiti: withRelative(tomorrow.fromTahiti, clock.nowMin, 24 * 60),
    isNextDay: true,
  };
}

export const FERRY_SCHEDULE_SOURCE_URL = "https://www.horaires-tahiti.com/The.json";
const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type FerryCopyStatus = {
  fetchedAt: string;
  stale: boolean;
  /** Texte public. Une copie ancienne n'est jamais présentée comme le fichier du jour. */
  label: string;
};

export function ferryCopyStatus(now: Date = new Date()): FerryCopyStatus {
  const fetchedAt = scheduleMeta.fetchedAt;
  const fetched = Date.parse(fetchedAt);
  const stale =
    !Number.isFinite(fetched) || now.getTime() - fetched > STALE_AFTER_MS;
  const when = Number.isFinite(fetched)
    ? new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Pacific/Tahiti",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(fetched))
    : "date inconnue";
  const label = stale
    ? `Copie du ${when}, plus de 7 jours. Ce n'est pas le fichier en ligne du jour.`
    : `Source : horaires-tahiti.com, relevé le ${when}.`;
  return { fetchedAt, stale, label };
}

export function nextPerCompany<T extends { company: string; minutesUntil: number }>(
  rows: T[],
): T[] {
  const byCompany = new Map<string, T>();
  for (const row of rows) {
    if (!byCompany.has(row.company)) byCompany.set(row.company, row);
  }
  return [...byCompany.values()].sort((a, b) => a.minutesUntil - b.minutesUntil);
}
