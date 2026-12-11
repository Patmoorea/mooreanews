/**
 * Vigilance météo officielle Météo-France Polynésie (meteo.pf).
 * API publique via rpcache.meteo.pf (token session cookie mfsession, ROT13).
 */

const METEO_API_BASE =
  "https://rpcache.meteo.pf/internet2018client/2.0";
const METEO_SESSION_URL = "https://meteo.pf/fr/vigilance";
export const METEO_VIGILANCE_PAGE = "https://meteo.pf/fr/vigilance";
export const METEO_VIGILANCE_MOOREA_PAGE =
  "https://meteo.pf/fr/vigilance/tahiti-moorea";
export const METEO_VIGILANCE_SOURCE_ID = "meteo-vigilance-vigi987";
export const INFOSCYCLONES_URL = "https://www.facebook.com/infoscyclones";
/** Carte sur la page Tahiti–Moorea (/carte renvoie 404 côté Météo-France). */
export const METEO_VIGILANCE_MAP_URL = METEO_VIGILANCE_MOOREA_PAGE;
export const METEO_CYCLONE_PAGE = "https://meteo.pf/fr/cyclone";

/** Zones Îles du Vent / Tahiti-Moorea (meteo.pf). */
export const MOOREA_VIGILANCE_ZONE_IDS = [
  "VIGI987-14",
  "VIGI987-14-01",
  "VIGI987-14-50",
  "VIGI987-14-51",
  "VIGI987-14-52",
  "VIGI987-14-53",
  "VIGI987-14-55",
  "VIGI987-14-56",
  "VIGI987-14-57",
  "VIGI987-14-58",
  "VIGI987-14-59",
  "VIGI987-14-60",
  "VIGI987-14-61",
  "VIGI987-14-62",
  "VIGI987-14-63",
] as const;

export const VIGILANCE_ZONE_LABELS: Record<string, string> = {
  "VIGI987-14": "Îles du Vent",
  "VIGI987-14-01": "Tahiti et Moorea (zone terre)",
  "VIGI987-14-50": "Moorea Est",
  "VIGI987-14-51": "Moorea Nord",
  "VIGI987-14-52": "Moorea Ouest",
  "VIGI987-14-53": "Tahiti Iti Sud",
  "VIGI987-14-55": "Tahiti Nui Est",
  "VIGI987-14-56": "Tahiti Nui Nord",
  "VIGI987-14-57": "Tahiti Nui Nord-Ouest",
  "VIGI987-14-58": "Tahiti Nui Faa'a",
  "VIGI987-14-59": "Tahiti Nui Ouest",
  "VIGI987-14-60": "Tahiti Nui Sud",
  "VIGI987-14-61": "Tahiti-Iti Nord",
  "VIGI987-14-62": "Tahiti-Iti Tautira Bourg",
  "VIGI987-14-63": "Tahiti-Iti Te-Pari",
};

/** Phénomènes vigilance meteo.pf — Polynésie (≠ numérotation métropole). */
export const PHENOMENON_LABELS: Record<number, string> = {
  1: "Vents violents",
  2: "Fortes pluies / inondations",
  3: "Orages",
  /** En Polynésie, l’id 9 couvre houle, vagues au littoral et submersions côtières. */
  9: "Fortes houles / vagues-submersion",
};

/** Alerte cyclone = filière séparée `alerte_cyclone` sur meteo.pf (pas le phénomène 9). */
export const CYCLONE_ALERT_LABEL = "Cyclone tropical";

type VigilanceColor = {
  id: number;
  level: number;
  name: string;
  hexaCode: string;
};

type SubdomainMaxColor = {
  domain_id: string;
  max_color_id: number;
};

export type VigilanceMaxColorResponse = {
  update_time: number;
  end_validity_time: number;
  domain_id: string;
  max_color_id: number;
  subdomains_max_color: SubdomainMaxColor[];
};

export type VigilanceTimelapsItem = {
  begin_time: number;
  end_time: number;
  color_id: number;
};

export type VigilanceTimelapsResponse = {
  update_time: number;
  end_validity_time: number;
  domain_id: string;
  timelaps: {
    phenomenon_id: number;
    timelaps_items: VigilanceTimelapsItem[];
  }[];
};

export type ActivePhenomenon = {
  id: number;
  label: string;
  colorId: number;
  colorName: string;
};

export type MeteoVigilanceSnapshot = {
  updateTime: number;
  endValidityTime: number;
  /**
   * Max de toute la Polynésie (VIGI987). Informatif seulement :
   * le niveau affiché et l'alerte Moorea n'en dépendent pas.
   */
  nationalMaxColorId: number;
  mooreaMaxColorId: number;
  mooreaZones: { id: string; label: string; maxColorId: number }[];
  cycloneMaxColorId: number | null;
  activePhenomena: ActivePhenomenon[];
  levelLabel: string;
  levelName: string;
  severity: "info" | "warning" | "alert";
  urgent: boolean;
  /** Une ligne pour bandeau / carte : phénomène + niveau + zone + validité. */
  publicSummary: string;
  details: string;
  sourceUrl: string;
  syncFingerprint: string;
};

const LEVEL_META: Record<
  number,
  { label: string; severity: "info" | "warning" | "alert"; urgent: boolean }
> = {
  1: { label: "Pas de vigilance particulière", severity: "info", urgent: false },
  2: { label: "Soyez attentif", severity: "info", urgent: false },
  3: { label: "Soyez très vigilant", severity: "warning", urgent: true },
  4: { label: "Une vigilance absolue s'impose", severity: "alert", urgent: true },
  5: { label: "Confinez-vous", severity: "alert", urgent: true },
};

const COLOR_NAMES: Record<number, string> = {
  1: "verte",
  2: "jaune",
  3: "orange",
  4: "rouge",
  5: "rouge",
};

function capitalizeWord(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Îles du Vent et sous-zones Tahiti–Moorea — pas les autres archipels. */
export function isMooreaVigilanceDomain(
  domainId: string | null | undefined,
): boolean {
  if (!domainId) return false;
  return domainId === "VIGI987-14" || domainId.startsWith("VIGI987-14-");
}

/** Même découpage pour l'alerte cyclone : CYCL987-14 = Îles du Vent. */
export function isMooreaCycloneDomain(
  domainId: string | null | undefined,
): boolean {
  if (!domainId) return false;
  return domainId === "CYCL987-14" || domainId.startsWith("CYCL987-14-");
}

function rot13(value: string): string {
  return value.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= "Z" ? 65 : 97;
    return String.fromCharCode(
      base + ((char.charCodeAt(0) - base + 13) % 26),
    );
  });
}

function parseMfSessionCookie(setCookie: string | null): string | null {
  if (!setCookie) return null;
  const match = setCookie.match(/mfsession=([^;]+)/i);
  if (!match?.[1]) return null;
  return rot13(decodeURIComponent(match[1]));
}

async function fetchMeteoToken(): Promise<string> {
  const res = await fetch(METEO_SESSION_URL, {
    headers: { "User-Agent": "MooreaNews/1.0 (+https://mooreanews.com)" },
    cache: "no-store",
  });
  const token = parseMfSessionCookie(res.headers.get("set-cookie"));
  if (!token) {
    throw new Error("Token météo.pf indisponible (cookie mfsession)");
  }
  return token;
}

async function meteoApiGet<T>(
  token: string,
  path: string,
  params: Record<string, string | number | null | undefined>,
): Promise<T> {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    qs.set(key, String(value));
  }
  const url = `${METEO_API_BASE}/${path}?${qs.toString()}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": "MooreaNews/1.0 (+https://mooreanews.com)",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`API meteo.pf ${path}: HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function maxForZones(
  subdomains: SubdomainMaxColor[],
  zoneIds: readonly string[],
): { max: number; zones: { id: string; label: string; maxColorId: number }[] } {
  const set = new Set(zoneIds);
  const zones = subdomains
    .filter((z) => set.has(z.domain_id))
    .map((z) => ({
      id: z.domain_id,
      label: VIGILANCE_ZONE_LABELS[z.domain_id] ?? z.domain_id,
      maxColorId: z.max_color_id,
    }))
    .filter((z) => z.maxColorId > 1)
    .sort((a, b) => b.maxColorId - a.maxColorId);

  const max = zones.reduce((m, z) => Math.max(m, z.maxColorId), 1);
  return { max, zones };
}

function formatValidity(endValidityTime: number): string {
  return new Date(endValidityTime * 1000).toLocaleString("fr-FR", {
    timeZone: "Pacific/Tahiti",
    dateStyle: "full",
    timeStyle: "short",
  });
}

function buildPublicSummary(
  activePhenomena: ActivePhenomenon[],
  levelId: number,
  endValidityTime: number,
  zonePhrase: string,
): string {
  const validity = formatValidity(endValidityTime);
  const levelWord = capitalizeWord(COLOR_NAMES[levelId] ?? "colorée");

  if (levelId < 2) {
    return "Pas de vigilance particulière — Tahiti et Moorea.";
  }

  if (activePhenomena.length > 0) {
    const phen = activePhenomena
      .map((p) => `${p.label} (${COLOR_NAMES[p.colorId] ?? "niveau " + p.colorId})`)
      .join(" · ");
    return `Vigilance ${levelWord} : ${phen} — ${zonePhrase} — valable jusqu'au ${validity}.`;
  }

  return `Vigilance ${levelWord} — ${zonePhrase} — ${LEVEL_META[levelId]?.label ?? "vigilance"} jusqu'au ${validity}.`;
}

function buildDetails(
  snapshot: {
    mooreaZones: { id: string; label: string; maxColorId: number }[];
    endValidityTime: number;
    activePhenomena: ActivePhenomenon[];
    levelLabel: string;
    levelId: number;
    publicSummary: string;
    zonePhrase: string;
    cycloneMaxColorId: number | null;
  },
): string {
  const lines: string[] = [];

  lines.push(snapshot.publicSummary);
  lines.push("");
  lines.push(
    `Bulletin Météo-France Polynésie · ${snapshot.levelLabel}.`,
  );
  lines.push(
    `Validité jusqu'au ${formatValidity(snapshot.endValidityTime)} (heure de Tahiti).`,
  );

  if (snapshot.levelId >= 2) {
    lines.push(`Zone : ${snapshot.zonePhrase}.`);
  }

  if (snapshot.activePhenomena.length > 0) {
    lines.push("");
    lines.push(`Phénomènes en vigilance sur ${snapshot.zonePhrase} :`);
    for (const p of snapshot.activePhenomena) {
      lines.push(
        `• ${p.label} — niveau ${COLOR_NAMES[p.colorId] ?? p.colorId} (${LEVEL_META[p.colorId]?.label ?? "vigilance"})`,
      );
    }
  } else if (snapshot.mooreaZones.length > 0) {
    lines.push("");
    lines.push(
      "Zones sous vigilance : " +
        snapshot.mooreaZones
          .slice(0, 8)
          .map((z) => `${z.label} (${COLOR_NAMES[z.maxColorId] ?? "niveau " + z.maxColorId})`)
          .join(", ") +
        (snapshot.mooreaZones.length > 8 ? "…" : ""),
    );
    lines.push(
      "Consultez la carte officielle pour le détail vent / pluie / houle / cyclone.",
    );
  }

  if (snapshot.cycloneMaxColorId !== null && snapshot.cycloneMaxColorId >= 2) {
    lines.push("");
    lines.push(
      `${CYCLONE_ALERT_LABEL} — ${snapshot.zonePhrase} : niveau ${COLOR_NAMES[snapshot.cycloneMaxColorId] ?? snapshot.cycloneMaxColorId} — Infos Cyclones (Facebook officiel).`,
    );
  }

  lines.push("");
  lines.push("Liens officiels :");
  lines.push(`→ Carte vigilance Tahiti–Moorea : ${METEO_VIGILANCE_MAP_URL}`);
  lines.push(`→ Bulletin complet : ${METEO_VIGILANCE_MOOREA_PAGE}`);
  lines.push(`→ Infos cyclones : ${INFOSCYCLONES_URL}`);

  return lines.join("\n");
}

/**
 * Phénomènes réellement en cours sur un timelaps.
 * Un domaine autre que VIGI987-14 (ex. VIGI987, max national) est ignoré :
 * le jaune Orages des Marquises ne doit pas devenir une alerte Moorea.
 */
export function activePhenomenaFromTimelaps(
  data: VigilanceTimelapsResponse | null,
  nowSec: number,
): ActivePhenomenon[] {
  if (!data || !isMooreaVigilanceDomain(data.domain_id)) return [];

  const active: ActivePhenomenon[] = [];
  for (const block of data.timelaps ?? []) {
    const label =
      PHENOMENON_LABELS[block.phenomenon_id] ??
      `Phénomène ${block.phenomenon_id}`;
    let maxColor = 0;
    for (const item of block.timelaps_items ?? []) {
      if (nowSec >= item.begin_time && nowSec < item.end_time) {
        maxColor = Math.max(maxColor, item.color_id);
      }
    }
    if (maxColor >= 2) {
      active.push({
        id: block.phenomenon_id,
        label,
        colorId: maxColor,
        colorName: COLOR_NAMES[maxColor] ?? String(maxColor),
      });
    }
  }
  return active.sort((a, b) => b.colorId - a.colorId);
}

/**
 * Niveau cyclone qui concerne Moorea / Îles du Vent.
 * Le max national CYCL987 (autre archipel) ne compte pas.
 */
export function mooreaCycloneColor(
  cyclone: VigilanceMaxColorResponse | null,
): number | null {
  if (!cyclone) return null;

  const localSubs = (cyclone.subdomains_max_color ?? []).filter((z) =>
    isMooreaCycloneDomain(z.domain_id),
  );
  if (localSubs.length > 0) {
    return localSubs.reduce((m, z) => Math.max(m, z.max_color_id), 1);
  }
  if (isMooreaCycloneDomain(cyclone.domain_id)) {
    return cyclone.max_color_id;
  }
  return null;
}

export type VigilanceBuildInput = {
  nowSec: number;
  vigilance: VigilanceMaxColorResponse;
  /** Timelaps de VIGI987-14 uniquement. Tout autre domain_id est ignoré. */
  localTimelaps: VigilanceTimelapsResponse | null;
  cyclone: VigilanceMaxColorResponse | null;
};

/** Interprète les réponses meteo.pf en ne retenant que Moorea / Îles du Vent. */
export function buildMeteoVigilanceSnapshot(
  input: VigilanceBuildInput,
): MeteoVigilanceSnapshot {
  const { vigilance } = input;
  const { max: mooreaMax, zones: mooreaZones } = maxForZones(
    vigilance.subdomains_max_color ?? [],
    MOOREA_VIGILANCE_ZONE_IDS,
  );
  const activePhenomena = activePhenomenaFromTimelaps(
    input.localTimelaps,
    input.nowSec,
  );
  const phenMax = activePhenomena.reduce((m, p) => Math.max(m, p.colorId), 1);
  const cycloneLevel = mooreaCycloneColor(input.cyclone);
  const cycloneContributes =
    cycloneLevel !== null && cycloneLevel >= 2 ? cycloneLevel : 1;
  const levelId = Math.max(mooreaMax, phenMax, cycloneContributes);
  const meta = LEVEL_META[levelId] ?? LEVEL_META[1];
  const colorName = COLOR_NAMES[levelId] ?? "inconnue";
  const zonePhrase = vigilanceZonePhrase({
    mooreaZones,
    mooreaMaxColorId: mooreaMax,
  });
  const publicSummary = buildPublicSummary(
    activePhenomena,
    levelId,
    vigilance.end_validity_time,
    zonePhrase,
  );
  const syncFingerprint = `${vigilance.update_time}|${levelId}|${cycloneLevel}|${activePhenomena.map((p) => `${p.id}:${p.colorId}`).join(",")}`;

  return {
    updateTime: vigilance.update_time,
    endValidityTime: vigilance.end_validity_time,
    nationalMaxColorId: vigilance.max_color_id,
    mooreaMaxColorId: mooreaMax,
    mooreaZones,
    cycloneMaxColorId: cycloneLevel,
    activePhenomena,
    levelLabel: meta.label,
    levelName: colorName,
    severity: meta.severity,
    urgent: meta.urgent || (cycloneLevel !== null && cycloneLevel >= 4),
    publicSummary,
    details: buildDetails({
      mooreaZones,
      endValidityTime: vigilance.end_validity_time,
      activePhenomena,
      levelLabel: meta.label,
      levelId,
      publicSummary,
      zonePhrase,
      cycloneMaxColorId: cycloneLevel,
    }),
    sourceUrl: METEO_VIGILANCE_MOOREA_PAGE,
    syncFingerprint,
  };
}

/** Récupère l'état actuel de la vigilance pour Moorea / Îles du Vent. */
export async function fetchMeteoVigilance(): Promise<MeteoVigilanceSnapshot> {
  const token = await fetchMeteoToken();
  const nowSec = Math.floor(Date.now() / 1000);

  const [vigi, cyclone, localTimelaps] = await Promise.all([
    meteoApiGet<VigilanceMaxColorResponse>(token, "warning/maxcolor", {
      warning_type: "vigilance",
      domain: "VIGI987",
      depth: 1,
    }),
    meteoApiGet<VigilanceMaxColorResponse>(token, "warning/maxcolor", {
      warning_type: "alerte_cyclone",
      domain: "CYCL987",
      depth: 1,
    }).catch(() => null),
    meteoApiGet<VigilanceTimelapsResponse>(token, "warning/timelaps", {
      warning_type: "vigilance",
      domain: "VIGI987-14",
    }).catch(() => null),
  ]);

  return buildMeteoVigilanceSnapshot({
    nowSec,
    vigilance: vigi,
    localTimelaps,
    cyclone,
  });
}

/** Zone citée dans le titre : archipel entier, ou sous-zones réellement colorées. */
export function vigilanceZonePhrase(
  snapshot: Pick<MeteoVigilanceSnapshot, "mooreaZones" | "mooreaMaxColorId">,
): string {
  const elevated = snapshot.mooreaZones.filter((z) => z.maxColorId >= 2);
  const coversArchipelago = elevated.some(
    (z) => z.id === "VIGI987-14" || z.id === "VIGI987-14-01",
  );
  if (coversArchipelago || elevated.length === 0) {
    return "Îles du Vent (Tahiti et Moorea)";
  }
  return elevated
    .slice(0, 4)
    .map((z) => z.label)
    .join(", ");
}

export function vigilanceAlertTitle(snapshot: MeteoVigilanceSnapshot): string {
  const color = capitalizeWord(snapshot.levelName);
  const zone = vigilanceZonePhrase(snapshot);

  const vigilancePhen =
    snapshot.activePhenomena.length > 0
      ? snapshot.activePhenomena
          .map((p) => {
            const lvl = COLOR_NAMES[p.colorId] ?? "";
            return lvl ? `${p.label} (${lvl})` : p.label;
          })
          .join(", ")
      : null;

  if (vigilancePhen) {
    return `Vigilance ${color} — ${vigilancePhen} — ${zone}`;
  }

  if (snapshot.cycloneMaxColorId !== null && snapshot.cycloneMaxColorId >= 2) {
    return `Alerte ${CYCLONE_ALERT_LABEL.toLowerCase()} — ${zone} — ${snapshot.levelLabel}`;
  }

  if (snapshot.mooreaMaxColorId >= 2) {
    return `Vigilance météo ${color} — ${zone}`;
  }

  return `Vigilance météo ${color} — Tahiti et Moorea`;
}

/**
 * Alerte site uniquement si Moorea / Îles du Vent (ou le cyclone local) est en vigilance.
 * Une vigilance aux Marquises, Tuamotu ou Australes ne crée pas d'alerte.
 */
export function vigilanceNeedsAlert(snapshot: MeteoVigilanceSnapshot): boolean {
  if (snapshot.mooreaMaxColorId >= 2) return true;
  if (snapshot.activePhenomena.length > 0) return true;
  if (snapshot.cycloneMaxColorId !== null && snapshot.cycloneMaxColorId >= 2) {
    return true;
  }
  return false;
}

/** Niveau pour la carte accueil (Tahiti–Moorea + phénomènes locaux + cyclone). */
export function vigilanceLocalLevel(snapshot: MeteoVigilanceSnapshot): number {
  const phenMax = snapshot.activePhenomena.reduce(
    (m, p) => Math.max(m, p.colorId),
    1,
  );
  let level = Math.max(snapshot.mooreaMaxColorId, phenMax);
  if (snapshot.cycloneMaxColorId !== null && snapshot.cycloneMaxColorId >= 2) {
    level = Math.max(level, snapshot.cycloneMaxColorId);
  }
  return level;
}

/** Titre court pour la carte météo accueil (Moorea / Îles du Vent seulement). */
export function vigilanceCardTitle(snapshot: MeteoVigilanceSnapshot): string {
  const local = vigilanceLocalLevel(snapshot);
  const zone = vigilanceZonePhrase(snapshot);

  if (local < 2) {
    return "Pas de vigilance particulière — Tahiti et Moorea";
  }
  if (snapshot.activePhenomena.length > 0) {
    return `${snapshot.activePhenomena.map((p) => p.label).join(" · ")} — ${zone}`;
  }
  if (snapshot.cycloneMaxColorId !== null && snapshot.cycloneMaxColorId >= 2) {
    return `Alerte ${CYCLONE_ALERT_LABEL.toLowerCase()} — ${zone}`;
  }
  const color = capitalizeWord(COLOR_NAMES[local] ?? "inconnue");
  return `Vigilance ${color} — ${zone}`;
}

/** Niveau affiché sur l’accueil (0 = vert, 2 = jaune, …). */
export function vigilanceDisplayLevel(snapshot: MeteoVigilanceSnapshot): number {
  return vigilanceLocalLevel(snapshot);
}

/** Retire la balise technique de synchro avant affichage public. */
export function meteoAlertPublicDetails(details: string | null): string {
  if (!details) return "";
  return details
    .replace(/\n<!--vigilance-sync:[^>]+-->/g, "")
    .replace(/\n*Affiche\s*:\s*https?:\/\/\S+/gi, "")
    .trim();
}
