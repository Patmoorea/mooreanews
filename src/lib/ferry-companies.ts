/**
 * Appli ferries : Aremiti Express, Tauati Ferry, Vaeara'i.
 *
 * Les calendriers Aremiti et Vaeara'i sont lus sur leurs bases publiques.
 * L'index de jour est celui de `ferry-day-index` (lundi = 0), le même que
 * l'accueil et /horaires-ferry. Ce module ne remplace pas ce relevé.
 *
 * Le code 3 n'est pas affiché comme un retard : le 10 décembre 2026, toutes les
 * traversées déjà passées étaient en code 3 et toutes les traversées à venir
 * en code 0. Seuls les codes déjà observés comme perturbation sont libellés.
 *
 * Tauati Ferry publie ses horaires en images. Une grille chiffrée n'est
 * utilisée que si l'URL de l'affiche est encore celle lue le 10 décembre 2026.
 */

import { aremitiShipName } from "./aremiti-vessel.ts";
import { isoWeekOf, tahitiCalendar } from "./ferry-day-index.ts";

export const DAY_KEYS = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
] as const;

export type DayKey = (typeof DAY_KEYS)[number];

export const FERRY_COMPANY_IDS = ["aremiti", "tauati", "vaearai"] as const;
export type FerryCompanyId = (typeof FERRY_COMPANY_IDS)[number];

export const FERRY_COMPANY_NAMES: Record<FerryCompanyId, string> = {
  aremiti: "Aremiti Express",
  tauati: "Tauati Ferry",
  vaearai: "Vaeara'i",
};

export type SailDirection = "tahiti-moorea" | "moorea-tahiti";

export type Disruption = "cancelled" | "delayed" | "boarding";

export type ScheduledTrip = {
  time: string;
  status?: number;
  vessel?: string;
  note?: string;
  nouveau?: boolean;
};

export type DayDirections = {
  /** Absent si ce sens n'est pas dans la source. Tableau vide si la source le publie sans départ. */
  fromTahiti?: ScheduledTrip[];
  fromMoorea?: ScheduledTrip[];
};

export type WeekSource = "firebase" | "posters" | "mixed";

export type WeekBlock = {
  year: number;
  isoWeek: number;
  monday: string;
  days: Partial<Record<DayKey, DayDirections>>;
  /** Absent pour Aremiti Express et Vaeara'i : la semaine vient de leur base. */
  source?: WeekSource;
};

export type Notice = {
  title: string;
  text: string;
  dateMs: number;
};

export type Poster = {
  label: string;
  url: string;
};

export type CompanyBlock = {
  id: FerryCompanyId;
  name: string;
  sourceUrl: string;
  sourceLabel: string;
  /** Site public, distinct de l'URL des données quand ce n'est pas la même. */
  publicSite?: string;
  fetchedAt: string;
  /** Absent si aucun flux d'annonces n'a été lu. Tableau vide si le flux a été lu sans annonce active. */
  notices?: Notice[];
  weeks?: WeekBlock[];
  posters?: Poster[];
  /** Instant ISO de la dernière modification publiée par la compagnie. */
  pageModifiedAt?: string;
};

export type FerrySnapshot = {
  generatedAt: string;
  companies: Partial<Record<FerryCompanyId, CompanyBlock>>;
};

export type UpcomingSail = {
  companyId: FerryCompanyId;
  companyName: string;
  direction: SailDirection;
  time: string;
  minutesUntil: number;
  dayKey: DayKey;
  isoDate: string;
  laterDay: boolean;
  vessel?: string;
  note?: string;
};

export type TahitiCivil = {
  year: number;
  month: number;
  day: number;
  isoDate: string;
  dayKey: DayKey;
  /** 0 = lundi … 6 = dimanche. */
  mondayIndex: number;
  isoWeek: number;
  isoWeekYear: number;
  nowMin: number;
};

export type TauatiGrid = {
  url: string;
  label: string;
  appliesFrom: string;
  appliesUntil: string;
  inForce: boolean;
  days: Record<DayKey, DayDirections>;
};

const AREMITI_DB =
  "https://aremiti-1d663-default-rtdb.europe-west1.firebasedatabase.app";
const VAEARAI_DB = "https://terevaupiti-default-rtdb.firebaseio.com";
const TAUATI_DB =
  "https://tuatea-prod-default-rtdb.europe-west1.firebasedatabase.app";
const TAUATI_PAGE =
  "https://tuateaferries.com/wp-json/wp/v2/pages?slug=horaires&_fields=modified,link,content";
const TAUATI_PUBLIC = "https://tuateaferries.com/fr/horaires/";

/** Mention imprimée sur les affiches Tauati Ferry, réservée aux horaires marqués *. */
export const TAUATI_LIMITED_NOTE =
  "Limité à 25 passagers - Transport d'hydrocarbures";

const TAUATI_HABITUAL_URL =
  "https://tuateaferries.com/app/uploads/2026/01/Horaires-Tauati-9-Fev.jpg";
const TAUATI_DEC14_URL =
  "https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg";

type PosterTrip = { time: string; note?: string; nouveau?: boolean };

const LIMITED: PosterTrip = {
  time: "",
  note: TAUATI_LIMITED_NOTE,
};

function sail(time: string, extra?: Omit<PosterTrip, "time">): PosterTrip {
  return { time, ...extra };
}

function limited(time: string, nouveau = false): PosterTrip {
  return nouveau
    ? { time, note: TAUATI_LIMITED_NOTE, nouveau: true }
    : { time, note: LIMITED.note };
}

/**
 * Grilles lues sur les deux affiches publiées le 10 décembre 2026.
 * Elles ne s'appliquent que tant que l'URL exacte est encore sur la page.
 */
const TAUATI_VERIFIED: {
  url: string;
  label: string;
  appliesFrom: string;
  appliesUntil: string;
  fromTahiti: Record<DayKey, PosterTrip[]>;
  fromMoorea: Record<DayKey, PosterTrip[]>;
}[] = [
  {
    url: TAUATI_HABITUAL_URL,
    label: "Horaires habituels",
    appliesFrom: "2026-02-09",
    appliesUntil: "2026-12-14",
    fromTahiti: {
      Lundi: [sail("05:40"), sail("08:30"), sail("11:15"), sail("15:00")],
      Mardi: [limited("05:40"), sail("08:30"), sail("11:15"), sail("15:00")],
      Mercredi: [sail("05:40"), sail("08:30"), sail("11:15"), sail("15:00")],
      Jeudi: [sail("05:40"), sail("08:30"), sail("11:15"), sail("15:00")],
      Vendredi: [
        sail("05:40"),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:30"),
      ],
      Samedi: [sail("07:00"), sail("09:30"), sail("12:00")],
      Dimanche: [sail("07:00"), sail("14:45"), sail("17:15")],
    },
    fromMoorea: {
      Lundi: [sail("07:15"), sail("10:00"), sail("12:30"), sail("16:15")],
      Mardi: [sail("07:15"), limited("10:00"), sail("12:30"), sail("16:15")],
      Mercredi: [sail("07:15"), sail("10:00"), sail("12:30"), sail("16:15")],
      Jeudi: [sail("07:15"), sail("10:00"), sail("12:30"), sail("16:15")],
      Vendredi: [
        sail("07:15"),
        sail("10:00"),
        sail("12:30"),
        sail("16:15"),
        sail("18:30"),
      ],
      Samedi: [sail("08:15"), sail("10:45"), sail("17:30")],
      Dimanche: [sail("13:30"), sail("16:00"), sail("18:30")],
    },
  },
  {
    url: TAUATI_DEC14_URL,
    label: "A partir du 14 Décembre",
    appliesFrom: "2026-12-14",
    appliesUntil: "9999-12-31",
    fromTahiti: {
      Lundi: [
        sail("06:10", { nouveau: true }),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:15", { nouveau: true }),
      ],
      Mardi: [
        limited("06:10", true),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:15", { nouveau: true }),
      ],
      Mercredi: [
        sail("06:10", { nouveau: true }),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:15", { nouveau: true }),
      ],
      Jeudi: [
        sail("06:10", { nouveau: true }),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:15", { nouveau: true }),
      ],
      Vendredi: [
        sail("06:10", { nouveau: true }),
        sail("08:30"),
        sail("11:15"),
        sail("15:00"),
        sail("17:15", { nouveau: true }),
      ],
      Samedi: [
        sail("07:00"),
        sail("09:30"),
        sail("12:00"),
        sail("16:15", { nouveau: true }),
      ],
      Dimanche: [
        sail("07:00"),
        sail("14:45"),
        sail("17:15"),
        sail("19:30", { nouveau: true }),
      ],
    },
    fromMoorea: {
      Lundi: [
        sail("05:00", { nouveau: true }),
        sail("07:15"),
        sail("10:00"),
        sail("12:30"),
        sail("16:15"),
      ],
      Mardi: [
        sail("05:00", { nouveau: true }),
        sail("07:15"),
        limited("10:00"),
        sail("12:30"),
        sail("16:15"),
      ],
      Mercredi: [
        sail("05:00", { nouveau: true }),
        sail("07:15"),
        sail("10:00"),
        sail("12:30"),
        sail("16:15"),
      ],
      Jeudi: [
        sail("05:00", { nouveau: true }),
        sail("07:15"),
        sail("10:00"),
        sail("12:30"),
        sail("16:15"),
      ],
      Vendredi: [
        sail("05:00", { nouveau: true }),
        sail("07:15"),
        sail("10:00"),
        sail("12:30"),
        sail("16:15"),
      ],
      Samedi: [
        sail("05:45", { nouveau: true }),
        sail("08:15"),
        sail("10:45"),
        sail("15:00", { nouveau: true }),
        sail("17:30"),
      ],
      Dimanche: [sail("13:30"), sail("16:00"), sail("18:30")],
    },
  },
];

export function sailDirectionTitle(direction: SailDirection): string {
  switch (direction) {
    case "tahiti-moorea":
      return "Papeete → Moorea";
    case "moorea-tahiti":
      return "Moorea → Papeete";
    default: {
      const exhaustive: never = direction;
      return exhaustive;
    }
  }
}

export function disruptionFromStatus(
  status: number | null | undefined,
): Disruption | null {
  if (status == null || Number.isNaN(status)) return null;
  if (status === 4 || status === 5 || status === 99) return "cancelled";
  if (status === 1) return "delayed";
  if (status === 2) return "boarding";
  return null;
}

export function disruptionLabel(kind: Disruption): string {
  switch (kind) {
    case "cancelled":
      return "Annulé";
    case "delayed":
      return "Retard";
    case "boarding":
      return "Embarquement";
    default: {
      const exhaustive: never = kind;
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

export function formatSailTime(hhmm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return hhmm;
  return `${match[1]}h${match[2]}`;
}

export function sailMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function addIsoDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

export function isoWeekParts(
  year: number,
  month: number,
  day: number,
): { isoWeek: number; isoWeekYear: number } {
  const { isoYear, isoWeek } = isoWeekOf(year, month, day);
  return { isoWeek, isoWeekYear: isoYear };
}

export function tahitiCivil(now = new Date()): TahitiCivil {
  const cal = tahitiCalendar(now);
  const dayKey = DAY_KEYS[cal.dayIndex] ?? "Lundi";
  const isoDate = `${String(cal.year).padStart(4, "0")}-${String(cal.month).padStart(2, "0")}-${String(cal.day).padStart(2, "0")}`;
  return {
    year: cal.year,
    month: cal.month,
    day: cal.day,
    isoDate,
    dayKey,
    mondayIndex: cal.dayIndex,
    isoWeek: cal.isoWeek,
    isoWeekYear: cal.isoYear,
    nowMin: cal.nowMin,
  };
}

export function formatTahitiInstant(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Pacific/Tahiti",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatIsoWeekday(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** Heure murale WordPress de tuateaferries.com, sans décalage : c'est l'heure de Tahiti. */
export function tahitiWallToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(local)) return null;
  return `${local}-10:00`;
}

function secondsToTime(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.floor(seconds / 60);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

type RawTrip = {
  timeBegin?: number;
  origin?: string;
  destination?: string;
  status?: number;
  vessel?: string;
};

function collectTrips(node: unknown): RawTrip[] {
  const out: RawTrip[] = [];
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if ("timeBegin" in value) {
      out.push(value as RawTrip);
      return;
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(node);
  return out;
}

function slotAt(
  node: unknown,
  index: number,
): { present: boolean; value: unknown } {
  if (Array.isArray(node)) {
    if (!(index in node)) return { present: false, value: undefined };
    return { present: true, value: node[index] };
  }
  if (node && typeof node === "object") {
    const key = String(index);
    if (!Object.prototype.hasOwnProperty.call(node, key)) {
      return { present: false, value: undefined };
    }
    return { present: true, value: (node as Record<string, unknown>)[key] };
  }
  return { present: false, value: undefined };
}

function withPublicAremitiVessel(trip: ScheduledTrip): ScheduledTrip {
  const ship = aremitiShipName(trip.vessel);
  if (!ship || ship === trip.vessel) return trip;
  return { ...trip, vessel: ship };
}

/** Suffixes Firebase (`Aremiti 6-4V`, `Aremiti 5-26v`) → nom public. Vaeara'i n'y passe pas. */
export function publicAremitiWeeks(weeks: WeekBlock[]): WeekBlock[] {
  return weeks.map((week) => {
    const days: WeekBlock["days"] = {};
    for (const dayKey of DAY_KEYS) {
      const day = week.days[dayKey];
      if (!day) continue;
      const next: DayDirections = {};
      if (day.fromTahiti) next.fromTahiti = day.fromTahiti.map(withPublicAremitiVessel);
      if (day.fromMoorea) next.fromMoorea = day.fromMoorea.map(withPublicAremitiVessel);
      days[dayKey] = next;
    }
    return { ...week, days };
  });
}

function tripsForDirection(
  node: unknown,
  origin: string,
  destination: string,
): ScheduledTrip[] {
  const trips: ScheduledTrip[] = [];
  for (const raw of collectTrips(node)) {
    if (raw.origin !== origin || raw.destination !== destination) continue;
    if (typeof raw.timeBegin !== "number") continue;
    const time = secondsToTime(raw.timeBegin);
    if (!time) continue;
    const trip: ScheduledTrip = { time };
    if (typeof raw.status === "number") trip.status = raw.status;
    const vessel = raw.vessel?.trim();
    if (vessel) trip.vessel = vessel;
    trips.push(trip);
  }
  trips.sort(
    (a, b) => (sailMinutes(a.time) ?? 0) - (sailMinutes(b.time) ?? 0),
  );
  return trips;
}

export function buildWeek(input: {
  year: number;
  isoWeek: number;
  monday: string;
  moz: unknown;
  ppt: unknown;
}): WeekBlock | null {
  if (input.moz == null || input.ppt == null) return null;
  const days: Partial<Record<DayKey, DayDirections>> = {};
  for (let index = 0; index < DAY_KEYS.length; index += 1) {
    const dayKey = DAY_KEYS[index];
    if (!dayKey) continue;
    const moz = slotAt(input.moz, index);
    const ppt = slotAt(input.ppt, index);
    if (!moz.present && !ppt.present) continue;
    const day: DayDirections = {};
    if (moz.present) {
      day.fromTahiti = tripsForDirection(moz.value, "PPT", "MOZ");
    }
    if (ppt.present) {
      day.fromMoorea = tripsForDirection(ppt.value, "MOZ", "PPT");
    }
    days[dayKey] = day;
  }
  return {
    year: input.year,
    isoWeek: input.isoWeek,
    monday: input.monday,
    days,
  };
}

function foldLabel(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * La base Tauati Ferry publie aussi Apetahi Express (îles Sous-le-Vent).
 * Une annonce dont le titre cite Apetahi et pas Tauati n'est pas une info Tauati Ferry.
 * Un titre qui cite les deux, ou aucun des deux, est conservé.
 */
export function isApetahiOnlyTitle(title: string): boolean {
  const folded = foldLabel(title);
  return folded.includes("apetahi") && !folded.includes("tauati");
}

export function readCompanyNotices(node: unknown, id: FerryCompanyId): Notice[] {
  const notices = readActiveNotices(node);
  if (id !== "tauati") return notices;
  return notices.filter((notice) => !isApetahiOnlyTitle(notice.title));
}

export function readActiveNotices(node: unknown): Notice[] {
  const list = Array.isArray(node)
    ? node
    : node && typeof node === "object"
      ? Object.values(node)
      : [];
  const notices: Notice[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (record.active !== true) continue;
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const text = typeof record.text === "string" ? record.text.trim() : "";
    if (!title && !text) continue;
    if (typeof record.date !== "number") continue;
    notices.push({ title, text, dateMs: record.date });
  }
  notices.sort((a, b) => b.dateMs - a.dateMs);
  return notices;
}

function decodeHtml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, num: string) =>
      String.fromCodePoint(Number(num)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

export function canonicalImageUrl(raw: string): string | null {
  let url = decodeHtml(raw).trim();
  url = url.replace(
    /^https?:\/\/i0\.wp\.com\/tuateaferries\.com\//,
    "https://tuateaferries.com/",
  );
  url = url.split("?")[0] ?? url;
  if (
    !/^https:\/\/tuateaferries\.com\/app\/uploads\/.+\.(jpe?g|png|webp)$/i.test(
      url,
    )
  ) {
    return null;
  }
  return url;
}

/** Affiches du bloc « Horaires du Tauati Ferry », pas celles d'un autre navire. */
export function extractTauatiPosters(html: string): Poster[] {
  const start = html.search(/Horaires du Tauati Ferry\s*<\/h1>/i);
  if (start < 0) return [];
  const rest = html.slice(start);
  const nextHeading = rest.slice(20).search(/<h1[\s>]/i);
  const section = nextHeading > 0 ? rest.slice(0, nextHeading + 20) : rest;
  const navMatch = section.match(
    /<div class="nav"><ul class="nav-tabs[\s\S]*?<\/ul><\/div>/,
  );
  const nav = navMatch?.[0] ?? "";
  const tabs = [
    ...nav.matchAll(/href="#([^"]+)"[\s\S]*?fusion-tab-heading">([^<]+)/g),
  ];
  const posters: Poster[] = [];
  const seen = new Set<string>();
  for (const tab of tabs) {
    const id = tab[1];
    const label = decodeHtml(tab[2] ?? "").trim();
    if (!id || !label) continue;
    const paneAt = section.indexOf(`id="${id}"`);
    if (paneAt < 0) continue;
    const pane = section.slice(paneAt, paneAt + 12000);
    const orig = pane.match(/data-orig-file="([^"]+)"/);
    const url = orig?.[1] ? canonicalImageUrl(orig[1]) : null;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    posters.push({ label, url });
  }
  return posters;
}

function posterTrips(trips: PosterTrip[]): ScheduledTrip[] {
  return trips.map((trip) => {
    const scheduled: ScheduledTrip = { time: trip.time };
    if (trip.note) scheduled.note = trip.note;
    if (trip.nouveau) scheduled.nouveau = true;
    return scheduled;
  });
}

export function tauatiGrids(
  posters: Poster[] | undefined,
  isoDate: string | null,
): TauatiGrid[] {
  if (!posters || posters.length === 0) return [];
  const urls = new Set(posters.map((poster) => poster.url));
  const grids: TauatiGrid[] = [];
  for (const verified of TAUATI_VERIFIED) {
    if (!urls.has(verified.url)) continue;
    const published = posters.find((poster) => poster.url === verified.url);
    const days = {} as Record<DayKey, DayDirections>;
    for (const dayKey of DAY_KEYS) {
      days[dayKey] = {
        fromTahiti: posterTrips(verified.fromTahiti[dayKey]),
        fromMoorea: posterTrips(verified.fromMoorea[dayKey]),
      };
    }
    grids.push({
      url: verified.url,
      label: published?.label || verified.label,
      appliesFrom: verified.appliesFrom,
      appliesUntil: verified.appliesUntil,
      inForce:
        isoDate != null &&
        isoDate >= verified.appliesFrom &&
        isoDate < verified.appliesUntil,
      days,
    });
  }
  return grids;
}

export function inForceTauatiGrid(
  posters: Poster[] | undefined,
  isoDate: string,
): TauatiGrid | null {
  return tauatiGrids(posters, isoDate).find((grid) => grid.inForce) ?? null;
}

function weekContaining(weeks: WeekBlock[], isoDate: string): WeekBlock | null {
  for (const week of weeks) {
    const sunday = addIsoDays(week.monday, 6);
    if (isoDate >= week.monday && isoDate <= sunday) return week;
  }
  return null;
}

function dayIndex(dayKey: DayKey): number {
  return DAY_KEYS.indexOf(dayKey);
}

function nextDatedTrip(
  weeks: WeekBlock[],
  civil: TahitiCivil,
  direction: SailDirection,
): UpcomingSail | null {
  for (let offset = 0; offset < 7; offset += 1) {
    const isoDate = addIsoDays(civil.isoDate, offset);
    const week = weekContaining(weeks, isoDate);
    if (!week) continue;
    const index = (civil.mondayIndex + offset) % 7;
    const dayKey = DAY_KEYS[index];
    if (!dayKey) continue;
    const day = week.days[dayKey];
    const list =
      direction === "tahiti-moorea" ? day?.fromTahiti : day?.fromMoorea;
    if (!list) continue;
    for (const trip of list) {
      if (disruptionFromStatus(trip.status) === "cancelled") continue;
      const minutes = sailMinutes(trip.time);
      if (minutes == null) continue;
      if (offset === 0 && minutes < civil.nowMin) continue;
      return {
        companyId: "aremiti",
        companyName: "",
        direction,
        time: trip.time,
        minutesUntil: offset * 1440 + minutes - civil.nowMin,
        dayKey,
        isoDate,
        laterDay: offset > 0,
        vessel: trip.vessel,
        note: trip.note,
      };
    }
  }
  return null;
}

function nextTemplateTrip(
  days: Record<DayKey, DayDirections>,
  civil: TahitiCivil,
  direction: SailDirection,
): UpcomingSail | null {
  let dayKey = civil.dayKey;
  for (let offset = 0; offset < 7; offset += 1) {
    const day = days[dayKey];
    const list =
      direction === "tahiti-moorea" ? day.fromTahiti : day.fromMoorea;
    for (const trip of list ?? []) {
      if (disruptionFromStatus(trip.status) === "cancelled") continue;
      const minutes = sailMinutes(trip.time);
      if (minutes == null) continue;
      if (offset === 0 && minutes < civil.nowMin) continue;
      return {
        companyId: "tauati",
        companyName: FERRY_COMPANY_NAMES.tauati,
        direction,
        time: trip.time,
        minutesUntil: offset * 1440 + minutes - civil.nowMin,
        dayKey,
        isoDate: addIsoDays(civil.isoDate, offset),
        laterDay: offset > 0,
        note: trip.note,
      };
    }
    const nextIndex = (dayIndex(dayKey) + 1) % DAY_KEYS.length;
    dayKey = DAY_KEYS[nextIndex] ?? "Lundi";
  }
  return null;
}

export function upcomingSails(
  snapshot: FerrySnapshot,
  now = new Date(),
): UpcomingSail[] {
  const civil = tahitiCivil(now);
  const sails: UpcomingSail[] = [];
  for (const id of FERRY_COMPANY_IDS) {
    const block = snapshot.companies[id];
    if (!block) continue;
    for (const direction of ["moorea-tahiti", "tahiti-moorea"] as const) {
      let sailForCompany: UpcomingSail | null = null;
      if (block.weeks && block.weeks.length > 0) {
        sailForCompany = nextDatedTrip(block.weeks, civil, direction);
      } else if (id === "tauati") {
        const grid = inForceTauatiGrid(block.posters, civil.isoDate);
        if (grid) {
          sailForCompany = nextTemplateTrip(grid.days, civil, direction);
        }
      }
      if (!sailForCompany) continue;
      sails.push({
        ...sailForCompany,
        companyId: id,
        companyName: FERRY_COMPANY_NAMES[id],
      });
    }
  }
  sails.sort((a, b) => a.minutesUntil - b.minutesUntil || a.companyName.localeCompare(b.companyName, "fr"));
  return sails;
}

export function asSnapshot(value: unknown): FerrySnapshot {
  const record =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const generatedAt =
    typeof record.generatedAt === "string" ? record.generatedAt : "";
  const companiesIn =
    record.companies && typeof record.companies === "object"
      ? (record.companies as Record<string, unknown>)
      : {};
  const companies: FerrySnapshot["companies"] = {};
  for (const id of FERRY_COMPANY_IDS) {
    const block = companiesIn[id];
    if (!block || typeof block !== "object") continue;
    const source = block as CompanyBlock;
    if (source.name !== FERRY_COMPANY_NAMES[id]) continue;
    companies[id] =
      id === "aremiti" && source.weeks
        ? { ...source, weeks: publicAremitiWeeks(source.weeks) }
        : source;
  }
  return { generatedAt, companies };
}

async function fetchJson(url: string): Promise<unknown | undefined> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return undefined;
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

/** Semaine en cours et les deux suivantes (Noël est couvert depuis le 10 décembre). */
export function weeksAround(now: Date): { year: number; isoWeek: number; monday: string }[] {
  const civil = tahitiCivil(now);
  const monday = addIsoDays(civil.isoDate, -civil.mondayIndex);
  return [0, 7, 14].map((offset) => {
    const start = addIsoDays(monday, offset);
    const [year, month, day] = start.split("-").map(Number);
    const parts = isoWeekParts(year ?? 0, month ?? 1, day ?? 1);
    return { year: parts.isoWeekYear, isoWeek: parts.isoWeek, monday: start };
  });
}

function tripFromTauati(raw: RawTrip): ScheduledTrip | null {
  if (typeof raw.timeBegin !== "number") return null;
  const time = secondsToTime(raw.timeBegin);
  if (!time) return null;
  const trip: ScheduledTrip = { time };
  if (typeof raw.status === "number") trip.status = raw.status;
  const vessel = typeof raw.vessel === "string" ? raw.vessel.trim() : "";
  if (/hydro/i.test(vessel)) trip.note = TAUATI_LIMITED_NOTE;
  return trip;
}

/** `null` ou liste vide : le jour est publié sans trajet. */
export function parseTauatiDay(day: unknown): ScheduledTrip[] {
  if (day == null) return [];
  const rows = Array.isArray(day)
    ? day
    : day && typeof day === "object"
      ? "timeBegin" in day || "dateBegin" in day
        ? [day]
        : Object.values(day)
      : [];
  const trips: ScheduledTrip[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const trip = tripFromTauati(row as RawTrip);
    if (trip) trips.push(trip);
  }
  trips.sort((a, b) => (sailMinutes(a.time) ?? 0) - (sailMinutes(b.time) ?? 0));
  return trips;
}

/** `null` si la semaine n'est pas dans la base. Un jour `null` dans la liste vaut aucun trajet. */
export function parseTauatiDirectionWeek(node: unknown): (ScheduledTrip[] | null)[] | null {
  if (node == null) return null;
  if (!Array.isArray(node)) return null;
  const days: (ScheduledTrip[] | null)[] = [];
  for (let index = 0; index < DAY_KEYS.length; index += 1) {
    if (!(index in node)) {
      days.push(null);
      continue;
    }
    days.push(parseTauatiDay(node[index]));
  }
  return days;
}

function posterWeek(input: {
  year: number;
  isoWeek: number;
  monday: string;
  posters: Poster[];
}): WeekBlock | null {
  const days: Partial<Record<DayKey, DayDirections>> = {};
  for (let index = 0; index < DAY_KEYS.length; index += 1) {
    const dayKey = DAY_KEYS[index];
    if (!dayKey) continue;
    const date = addIsoDays(input.monday, index);
    const grid = inForceTauatiGrid(input.posters, date);
    const posterDay = grid?.days[dayKey];
    if (!posterDay) continue;
    days[dayKey] = {
      fromTahiti: posterDay.fromTahiti,
      fromMoorea: posterDay.fromMoorea,
    };
  }
  if (Object.keys(days).length === 0) return null;
  return {
    year: input.year,
    isoWeek: input.isoWeek,
    monday: input.monday,
    days,
    source: "posters",
  };
}

export function buildTauatiWeek(input: {
  year: number;
  isoWeek: number;
  monday: string;
  /** `/Calendar/MOZ/PPT` : Moorea → Papeete. `null` = semaine absente. */
  mooreaToTahiti: unknown;
  /** `/Calendar/PPT/MOZ` : Papeete → Moorea. `null` = semaine absente. */
  tahitiToMoorea: unknown;
  posters?: Poster[];
}): WeekBlock | null {
  const fromMoorea = parseTauatiDirectionWeek(input.mooreaToTahiti);
  const fromTahiti = parseTauatiDirectionWeek(input.tahitiToMoorea);
  const posters = input.posters ?? [];
  if (fromMoorea == null && fromTahiti == null) {
    return posterWeek({ ...input, posters });
  }
  const days: Partial<Record<DayKey, DayDirections>> = {};
  for (let index = 0; index < DAY_KEYS.length; index += 1) {
    const dayKey = DAY_KEYS[index];
    if (!dayKey) continue;
    const date = addIsoDays(input.monday, index);
    const posterDay = inForceTauatiGrid(posters, date)?.days[dayKey];
    const day: DayDirections = {};
    if (fromMoorea) {
      const slot = fromMoorea[index];
      if (slot != null) day.fromMoorea = slot;
    } else if (posterDay?.fromMoorea) {
      day.fromMoorea = posterDay.fromMoorea;
    }
    if (fromTahiti) {
      const slot = fromTahiti[index];
      if (slot != null) day.fromTahiti = slot;
    } else if (posterDay?.fromTahiti) {
      day.fromTahiti = posterDay.fromTahiti;
    }
    if (day.fromMoorea || day.fromTahiti) days[dayKey] = day;
  }
  if (Object.keys(days).length === 0) return null;
  const source: WeekSource =
    fromMoorea && fromTahiti ? "firebase" : "mixed";
  return {
    year: input.year,
    isoWeek: input.isoWeek,
    monday: input.monday,
    days,
    source,
  };
}

async function loadFirebaseCompany(
  id: "aremiti" | "vaearai",
  now: Date,
): Promise<CompanyBlock | null> {
  const database = id === "aremiti" ? AREMITI_DB : VAEARAI_DB;
  const weeks = weeksAround(now);
  const [weekResults, noticesRaw] = await Promise.all([
    Promise.all(
      weeks.map(async (week) => {
        const [moz, ppt] = await Promise.all([
          fetchJson(`${database}/Calendar/${week.year}/${week.isoWeek}/MOZ.json`),
          fetchJson(`${database}/Calendar/${week.year}/${week.isoWeek}/PPT.json`),
        ]);
        if (moz === undefined || ppt === undefined) return null;
        return buildWeek({ ...week, moz, ppt });
      }),
    ),
    fetchJson(`${database}/notifications.json`),
  ]);
  const loaded = weekResults.filter((week): week is WeekBlock => week != null);
  if (loaded.length === 0) return null;
  const block: CompanyBlock = {
    id,
    name: FERRY_COMPANY_NAMES[id],
    sourceUrl: database,
    sourceLabel:
      id === "aremiti"
        ? "Calendrier public Aremiti Express"
        : "Calendrier public Vaeara'i",
    publicSite:
      id === "aremiti" ? "https://www.aremiti.pf" : "https://www.vaearai.pf",
    fetchedAt: new Date().toISOString(),
    weeks: id === "aremiti" ? publicAremitiWeeks(loaded) : loaded,
  };
  if (noticesRaw !== undefined) {
    block.notices = readActiveNotices(noticesRaw);
  }
  return block;
}

async function loadTauatiPosters(): Promise<{
  posters: Poster[];
  pageModifiedAt?: string;
}> {
  const payload = await fetchJson(TAUATI_PAGE);
  const page = Array.isArray(payload) ? payload[0] : null;
  if (!page || typeof page !== "object") return { posters: [] };
  const record = page as { modified?: unknown; content?: { rendered?: unknown } };
  const html =
    typeof record.content?.rendered === "string" ? record.content.rendered : "";
  const posters = extractTauatiPosters(html);
  const modified =
    typeof record.modified === "string" ? tahitiWallToIso(record.modified) : null;
  return {
    posters,
    ...(modified ? { pageModifiedAt: modified } : {}),
  };
}

async function loadTauatiCompany(now: Date): Promise<CompanyBlock | null> {
  const weeks = weeksAround(now);
  const [fetchedWeeks, noticesRaw, posterFile] = await Promise.all([
    Promise.all(
      weeks.map(async (week) => {
        const [mooreaToTahiti, tahitiToMoorea] = await Promise.all([
          fetchJson(
            `${TAUATI_DB}/Calendar/MOZ/PPT/${week.year}/${week.isoWeek}.json`,
          ),
          fetchJson(
            `${TAUATI_DB}/Calendar/PPT/MOZ/${week.year}/${week.isoWeek}.json`,
          ),
        ]);
        return { week, mooreaToTahiti, tahitiToMoorea };
      }),
    ),
    fetchJson(`${TAUATI_DB}/notifications.json`),
    loadTauatiPosters(),
  ]);

  const built: WeekBlock[] = [];
  let databaseFailed = false;
  for (const item of fetchedWeeks) {
    if (item.mooreaToTahiti === undefined || item.tahitiToMoorea === undefined) {
      databaseFailed = true;
      continue;
    }
    const week = buildTauatiWeek({
      ...item.week,
      mooreaToTahiti: item.mooreaToTahiti,
      tahitiToMoorea: item.tahitiToMoorea,
      posters: posterFile.posters,
    });
    if (week) built.push(week);
  }
  if (built.length === 0 && databaseFailed && posterFile.posters.length > 0) {
    for (const week of weeks) {
      const fallback = buildTauatiWeek({
        ...week,
        mooreaToTahiti: null,
        tahitiToMoorea: null,
        posters: posterFile.posters,
      });
      if (fallback) built.push(fallback);
    }
  }
  if (built.length === 0 && posterFile.posters.length === 0) return null;

  const fromDatabase = built.some((week) => week.source !== "posters");
  const needsPosters = built.some((week) => week.source !== "firebase");
  const block: CompanyBlock = {
    id: "tauati",
    name: FERRY_COMPANY_NAMES.tauati,
    sourceUrl: fromDatabase ? TAUATI_DB : TAUATI_PUBLIC,
    sourceLabel: fromDatabase
      ? "Calendrier public Tauati Ferry"
      : "Page officielle des horaires",
    publicSite: TAUATI_PUBLIC,
    fetchedAt: new Date().toISOString(),
    weeks: built,
  };
  if (needsPosters && posterFile.posters.length > 0) block.posters = posterFile.posters;
  if (!fromDatabase && posterFile.pageModifiedAt) {
    block.pageModifiedAt = posterFile.pageModifiedAt;
  }
  if (noticesRaw !== undefined) {
    block.notices = readCompanyNotices(noticesRaw, "tauati");
  }
  return block;
}

export async function loadCompanyBlocks(
  now = new Date(),
): Promise<Partial<Record<FerryCompanyId, CompanyBlock>>> {
  const [aremiti, vaearai, tauati] = await Promise.all([
    loadFirebaseCompany("aremiti", now),
    loadFirebaseCompany("vaearai", now),
    loadTauatiCompany(now),
  ]);
  const blocks: Partial<Record<FerryCompanyId, CompanyBlock>> = {};
  if (aremiti) blocks.aremiti = aremiti;
  if (vaearai) blocks.vaearai = vaearai;
  if (tauati) blocks.tauati = tauati;
  return blocks;
}

export function mergeSnapshot(
  base: FerrySnapshot,
  updates: Partial<Record<FerryCompanyId, CompanyBlock>>,
  generatedAt: string,
): FerrySnapshot {
  const companies: FerrySnapshot["companies"] = { ...base.companies };
  for (const id of FERRY_COMPANY_IDS) {
    const update = updates[id];
    if (update) companies[id] = update;
  }
  return { generatedAt, companies };
}
