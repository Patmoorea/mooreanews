/**
 * Calendrier civil de Tahiti (UTC−10, sans heure d'été)
 * et index des calendriers Firebase Aremiti / Vaeara'i.
 *
 * Ces bases indexent la semaine du lundi = 0 au dimanche = 6.
 * Le jour JavaScript (dimanche = 0 … samedi = 6) décale Aremiti d'un jour :
 * un jeudi lisait le vendredi.
 */

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

export type TahitiCalendar = {
  year: number;
  month: number;
  day: number;
  /** lundi = 0 … dimanche = 6 */
  dayIndex: number;
  isoYear: number;
  isoWeek: number;
  /** Ex. `2026-W50`. */
  weekKey: string;
  nowMin: number;
  weekday: string;
};

export function tahitiCalendar(now: Date = new Date()): TahitiCalendar {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Pacific/Tahiti",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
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
  const dayIndex = WEEKDAY_INDEX[weekday];
  if (dayIndex == null) {
    throw new Error(`jour Tahiti inconnu: ${weekday}`);
  }

  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const { isoYear, isoWeek } = isoWeekOf(year, month, day);

  return {
    year,
    month,
    day,
    dayIndex,
    isoYear,
    isoWeek,
    weekKey: weekKey(isoYear, isoWeek),
    nowMin: hour * 60 + safeMinute,
    weekday,
  };
}

/** Index Firebase partagé par Aremiti et Vaeara'i. */
export function firebaseDayIndex(now: Date = new Date()): number {
  return tahitiCalendar(now).dayIndex;
}

export function weekKey(isoYear: number, isoWeek: number): string {
  return `${isoYear}-W${String(isoWeek).padStart(2, "0")}`;
}

export function isoWeekOf(
  year: number,
  month: number,
  day: number,
): { isoYear: number; isoWeek: number } {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { isoYear, isoWeek };
}

export function addCalendarDays(
  year: number,
  month: number,
  day: number,
  delta: number,
): { year: number; month: number; day: number } {
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

/** Instant dont le calendrier de Tahiti est ce jour-là (midi, pour lire le jour). */
export function tahitiNoon(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 22, 0, 0));
}

/** Lendemain civil à Tahiti, à midi heure de Tahiti. */
export function nextTahitiNoon(now: Date): Date {
  const cal = tahitiCalendar(now);
  const next = addCalendarDays(cal.year, cal.month, cal.day, 1);
  return tahitiNoon(next.year, next.month, next.day);
}
