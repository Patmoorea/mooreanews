/**
 * Médecins de garde — affiche officielle publiée par le COPPF
 * https://www.ordre-pharmaciens-polynesie.com/medecins-de-garde/
 */

import type { GardeMooreaSnapshot } from "@/lib/garde-moorea-auto";
import { inferWeekendFromPostDate, isMooreaGardeDoctor } from "@/lib/garde-announcement-parse";
import {
  isGardeWeekRelevant,
  pickBestGardeSnapshot,
} from "@/lib/garde-moorea-data";
import {
  formatTahitiDay,
  isWeekdayPublicHolidayIso,
  tahitiDateKey,
  tahitiHolidayLabel,
} from "@/lib/tahiti-holidays";

export const COPPF_MEDECINS_GARDE_URL =
  "https://www.ordre-pharmaciens-polynesie.com/medecins-de-garde/";

export const COPPF_PHARMACIES_GARDE_URL =
  "https://www.ordre-pharmaciens-polynesie.com/pharmacies-de-garde/";

export type GardeDateRange = {
  validFrom: string;
  validTo: string;
  label: string;
};

/** Samedi–dimanche de la semaine ISO N (affiche type 2026_GARDES_SEM26.jpg). */
export function weekendFromIsoWeek(
  year: number,
  isoWeek: number,
): GardeDateRange {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(jan4);
  mondayWeek1.setUTCDate(jan4.getUTCDate() - dayOfWeek + 1);
  const monday = new Date(mondayWeek1);
  monday.setUTCDate(mondayWeek1.getUTCDate() + (isoWeek - 1) * 7);
  const saturday = new Date(monday);
  saturday.setUTCDate(monday.getUTCDate() + 5);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const validFrom = saturday.toISOString().slice(0, 10);
  const validTo = sunday.toISOString().slice(0, 10);
  return {
    validFrom,
    validTo,
    label: `Semaine ${isoWeek} — samedi ${validFrom.slice(8, 10)} / dimanche ${validTo.slice(8, 10)}`,
  };
}

/**
 * Affiche férié COPPF type 2026_GARDES_1402maj.jpg → jour 14 + mois du dossier upload (07).
 * WordPress ajoute -1 (doublon) et -480x555 (miniature) : 2026_GARDES_2011-1.jpg
 * reste le 20 du mois du dossier.
 * L'année du nom de fichier (2027_GARDES_…) prime sur le dossier d'upload :
 * les affiches de janvier sont souvent déposées en décembre de l'année précédente.
 */
export function holidayRosterStem(fname: string): string {
  return fname
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/-\d+x\d+$/i, "")
    .replace(/-scaled$/i, "")
    .replace(/-\d{1,2}$/, "");
}

/** Année écrite en tête du fichier COPPF (2027_GARDES_0101), sinon l'indice fourni. */
export function coppfYearFromFilename(fname: string, yearHint?: number): number {
  const named = holidayRosterStem(fname).match(/^(20\d{2})[_-]/);
  if (named) return Number(named[1]);
  return yearHint ?? new Date().getFullYear();
}

export function holidayDatesFromFilename(
  fname: string,
  yearHint?: number,
  monthHint?: number,
): GardeDateRange | null {
  const base = holidayRosterStem(fname);
  // GARDES_1402maj, GARDES_1407, GARDES_2011, GARDE_14_07…
  const ddmmyy =
    base.match(/gardes?[_\-]?(\d{2})(\d{2})(?:maj|bis|v\d+)?$/i) ??
    base.match(/(\d{2})(\d{2})(?:maj|bis)$/i);
  if (!ddmmyy) return null;

  const day = Number(ddmmyy[1]);
  let month = Number(ddmmyy[2]);
  // 1402maj / 1402bis : le second nombre est une version, pas le mois.
  const versionedMonth = /(?:maj|bis|v\d+)$/i.test(base);

  // Le mois du dossier ne remplace le JJMM que pour une version (1402maj en juillet).
  // 2027_GARDES_0101.jpg déposé dans /2026/12/ reste le 1er janvier, pas le 1er décembre.
  if (
    versionedMonth &&
    monthHint &&
    monthHint >= 1 &&
    monthHint <= 12 &&
    month !== monthHint
  ) {
    month = monthHint;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const year = coppfYearFromFilename(fname, yearHint);
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const fakeNoon = new Date(`${iso}T12:00:00.000Z`);
  const holiday = tahitiHolidayLabel(fakeNoon);
  const dayLabel = formatTahitiDay(fakeNoon);
  return {
    validFrom: iso,
    validTo: iso,
    label: holiday ? `${dayLabel} — ${holiday}` : `${dayLabel} — jour férié`,
  };
}

function datesFromImageUrl(url: string): GardeDateRange | null {
  const fname = (url.split("/").pop() ?? "").replace(/\.[a-z]+$/i, "");
  const yearFromPath = url.match(/uploads\/(\d{4})\//)?.[1];
  const monthFromPath = url.match(/uploads\/\d{4}\/(\d{2})\//)?.[1];
  const year = coppfYearFromFilename(
    fname,
    yearFromPath ? Number(yearFromPath) : undefined,
  );
  const monthHint = monthFromPath ? Number(monthFromPath) : undefined;

  const holiday = holidayDatesFromFilename(fname, year, monthHint);
  if (holiday) return holiday;

  const sem = fname.match(/SEM(\d{1,2})/i);
  if (sem) {
    return weekendFromIsoWeek(year, Number(sem[1]));
  }

  // Éviter de parser 2026/07/2026… comme jour 20
  const explicit =
    fname.match(/^(\d{4})[._-](\d{2})[._-](\d{2})/) ??
    fname.match(/(\d{4})(\d{2})(\d{2})/);
  if (explicit) {
    const iso = `${explicit[1]}-${explicit[2]}-${explicit[3]}T12:00:00.000Z`;
    return inferWeekendFromPostDate(iso);
  }

  return null;
}

export function coppfDatesFromImageUrl(url: string): GardeDateRange | null {
  return datesFromImageUrl(url);
}

function isoAddDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

/** Affiche JJMM d'un férié en semaine, aujourd'hui ou dans les 2 jours précédents. */
function weekdayHolidayInPreview(validFrom: string, todayKey: string): boolean {
  if (!isWeekdayPublicHolidayIso(validFrom)) return false;
  return todayKey >= isoAddDays(validFrom, -2) && todayKey <= validFrom;
}

function scoreCoppfImageFileName(
  year: string,
  month: string,
  fname: string,
  todayKey: string,
): number {
  const lower = fname.toLowerCase();
  if (/logo|favicon|plan|situation|cropped|carte/.test(lower)) return -1;
  if (lower.includes("logo-texte")) return -1;

  const rosterYear = coppfYearFromFilename(fname, Number(year));
  let score = rosterYear * 10_000 + Number(month) * 100;
  const holiday = holidayDatesFromFilename(fname, rosterYear, Number(month));
  if (holiday) {
    // Un férié en semaine (ex. 2026_GARDES_1111) doit gagner dès la veille.
    // Un fichier « férié » hors de cette fenêtre ne doit pas écraser la SEM du week-end.
    if (weekdayHolidayInPreview(holiday.validFrom, todayKey) || holiday.validFrom === todayKey) {
      score += 50_000;
    } else {
      score -= 20_000;
    }
  }
  const sem = lower.match(/sem(\d{1,2})/);
  if (sem) score += 5_000 + Number(sem[1]) * 10;
  if (/garde|medecin|screenshot|drive/.test(lower)) score += 200;
  if (/gardes_\d{4}/.test(lower)) score += 150;
  // La miniature WordPress ne doit pas passer devant le fichier d'origine.
  if (/-\d+x\d+\./.test(lower)) score -= 40;
  if (/ferie|férié|maj/.test(lower) && holiday?.validFrom === todayKey) score += 400;
  return score;
}

export function parseCoppfGardeImagesFromHtml(html: string, now = new Date()): {
  url: string;
  score: number;
  postedAt?: string;
  dates: GardeDateRange | null;
}[] {
  const todayKey = tahitiDateKey(now);
  const candidates: {
    url: string;
    score: number;
    postedAt?: string;
    dates: GardeDateRange | null;
  }[] = [];
  // src / data-src (lazy-load) / srcset / href, http(s), avec ou sans www, JPG/PNG/WEBP
  // (l'affiche est parfois une capture d'écran téléphone en .jpg).
  const re =
    /(https?:\/\/(?:www\.)?ordre-pharmaciens-polynesie\.com\/wp-content\/uploads\/(\d{4})\/(\d{2})\/([^"'\s,<>?]+\.(?:jpe?g|png|webp)))/gi;

  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const url = match[1]!;
    const fname = match[4]!;
    const score = scoreCoppfImageFileName(match[2]!, match[3]!, fname, todayKey);
    if (score < 0) continue;

    const dates = datesFromImageUrl(url);
    const dateM = fname.toLowerCase().match(/(\d{4})(\d{2})(\d{2})/);
    const postedAt = dateM
      ? `${dateM[1]}-${dateM[2]}-${dateM[3]}T12:00:00.000Z`
      : dates
        ? `${dates.validFrom}T12:00:00.000Z`
        : `${match[2]}-${match[3]}-01T12:00:00.000Z`;

    candidates.push({ url, score, postedAt, dates });
  }

  candidates.sort((a, b) => {
    const aRel = a.dates ? Number(isGardeWeekRelevant(now, a.dates.validFrom, a.dates.validTo)) : 0;
    const bRel = b.dates ? Number(isGardeWeekRelevant(now, b.dates.validFrom, b.dates.validTo)) : 0;
    if (aRel !== bRel) return bRel - aRel;
    return b.score - a.score;
  });
  return candidates;
}

/** Toutes les affiches garde COPPF (SEM + férié JJMM). */
export async function fetchCoppfGardeImageUrls(now = new Date()): Promise<
  { imageUrl: string; postedAt?: string; dates: GardeDateRange | null }[]
> {
  try {
    const res = await fetch(COPPF_MEDECINS_GARDE_URL, {
      headers: {
        Accept: "text/html",
        "User-Agent": "MooreaNews/1.0 (+https://www.mooreanews.com; garde COPPF)",
      },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) return [];

    const candidates = parseCoppfGardeImagesFromHtml(await res.text(), now);
    const seen = new Set<string>();
    const out: { imageUrl: string; postedAt?: string; dates: GardeDateRange | null }[] = [];

    for (const c of candidates) {
      if (seen.has(c.url)) continue;
      seen.add(c.url);
      if (c.score < 200) continue;
      out.push({ imageUrl: c.url, postedAt: c.postedAt, dates: c.dates });
    }

    return out;
  } catch {
    return [];
  }
}

/** Récupère l'URL de l'affiche médecins la plus pertinente pour aujourd'hui. */
export async function fetchCoppfGardeImageUrl(now = new Date()): Promise<{
  imageUrl: string;
  postedAt?: string;
  dates: GardeDateRange | null;
} | null> {
  const images = await fetchCoppfGardeImageUrls(now);
  return images[0] ?? null;
}

/** Vrai si l'image COPPF est le tableau d'un jour férié en semaine, dans la fenêtre de veille. */
export function isListedWeekdayHolidayRoster(
  dates: { validFrom: string; validTo: string } | null | undefined,
  now: Date,
): boolean {
  if (!dates?.validFrom || dates.validFrom !== dates.validTo) return false;
  if (!isWeekdayPublicHolidayIso(dates.validFrom)) return false;
  return isGardeWeekRelevant(now, dates.validFrom, dates.validTo);
}

export function coppfSnapshotFromImages(
  images: { imageUrl: string; postedAt?: string; dates: GardeDateRange | null }[],
  now = new Date(),
): GardeMooreaSnapshot | null {
  for (const image of images) {
    const dates =
      image.dates ??
      datesFromImageUrl(image.imageUrl) ??
      (image.postedAt ? inferWeekendFromPostDate(image.postedAt) : null);

    if (!dates) continue;
    if (!isGardeWeekRelevant(now, dates.validFrom, dates.validTo)) continue;

    return {
      ...dates,
      doctor: null,
      pharmacy: null,
      communePosterUrl: image.imageUrl,
      posterImageUrl: null,
      sourceUrl: COPPF_MEDECINS_GARDE_URL,
      syncedAt: new Date().toISOString(),
    };
  }

  return null;
}

/** Snapshot COPPF (affiche hebdo ou jour férié) — source prioritaire. */
export async function fetchCoppfGardeSnapshot(
  now = new Date(),
): Promise<GardeMooreaSnapshot | null> {
  const images = await fetchCoppfGardeImageUrls(now);
  if (!images.length) return null;
  return coppfSnapshotFromImages(images, now);
}

/** @deprecated Utiliser fetchCoppfGardeSnapshot */
export async function fetchGardeFromOrdrePharmaciens(
  now = new Date(),
): Promise<GardeMooreaSnapshot | null> {
  return fetchCoppfGardeSnapshot(now);
}

export function mergeGardeSnapshots(
  primary: GardeMooreaSnapshot,
  supplement: GardeMooreaSnapshot,
): GardeMooreaSnapshot {
  return {
    ...primary,
    doctor:
      primary.doctor?.name && isMooreaGardeDoctor(primary.doctor)
        ? primary.doctor
        : supplement.doctor && isMooreaGardeDoctor(supplement.doctor)
          ? supplement.doctor
          : primary.doctor?.name
            ? primary.doctor
            : supplement.doctor ?? primary.doctor,
    pharmacy: primary.pharmacy?.name ? primary.pharmacy : supplement.pharmacy ?? primary.pharmacy,
    pharmacyHours:
      primary.pharmacyHours?.length ? primary.pharmacyHours : supplement.pharmacyHours,
    doctorHours: primary.doctorHours ?? supplement.doctorHours,
    doctorAddress: primary.doctorAddress ?? supplement.doctorAddress,
    communePosterUrl: primary.communePosterUrl ?? supplement.communePosterUrl,
    posterImageUrl: primary.posterImageUrl ?? supplement.posterImageUrl,
    articleSlug: primary.articleSlug ?? supplement.articleSlug,
    sourceUrl: primary.sourceUrl ?? supplement.sourceUrl,
    syncedAt: new Date().toISOString(),
  };
}

export async function pickGardeWithCoppf(
  candidates: GardeMooreaSnapshot[],
  now = new Date(),
): Promise<GardeMooreaSnapshot | null> {
  const coppf = await fetchCoppfGardeSnapshot(now).catch(() => null);
  const all = coppf ? [coppf, ...candidates] : candidates;
  const best = pickBestGardeSnapshot(all.filter(Boolean), now);
  if (!best) return coppf;

  if (coppf && coppf.validFrom === best.validFrom) {
    return mergeGardeSnapshots(coppf, best);
  }
  return best;
}
