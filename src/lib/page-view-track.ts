/**
 * Préparation d'une ligne page_views côté navigateur.
 * Aucun appel serveur : l'insert part ensuite vers Supabase avec la clé anon.
 */

import { deviceTypeFromUserAgent, type DeviceType } from "@/lib/device-type";
import { parseUtmFromSearch, type UtmParams } from "@/lib/utm";

export const VISITOR_STORAGE_KEY = "mn_visitor_id";
export const SESSION_PATHS_KEY = "mn_pageview_paths";

/**
 * Bots évidents. « cubot » est une marque de téléphone : on retire ce jeton
 * avant de chercher « bot », pour ne pas écarter ces visiteurs.
 */
const BOT_UA =
  /bot|crawl|spider|slurp|headless|phantom|selenium|puppeteer|playwright|wget|curl\/|python-requests|scrapy|httpclient|lighthouse|facebookexternalhit|embedly|previewbot/i;

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export type PageViewInsert = {
  path: string;
  referrer: string | null;
  visitor_id: string;
  device_type: DeviceType;
};

export function isObviousBotUserAgent(ua: string): boolean {
  const raw = ua.trim();
  if (!raw) return true;
  const withoutPhoneBrand = raw.replace(/cubot/gi, "");
  return BOT_UA.test(withoutPhoneBrand);
}

/** Identifiant visiteur stable (localStorage), ou « anonymous » si le stockage est bloqué. */
export function readVisitorId(storage: KeyValueStorage): string {
  try {
    let id = storage.getItem(VISITOR_STORAGE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      storage.setItem(VISITOR_STORAGE_KEY, id);
    }
    return id.slice(0, 64);
  } catch {
    return "anonymous";
  }
}

/**
 * Vrai si ce chemin n'a pas encore été compté dans la session.
 * En cas de stockage indisponible, on laisse passer (le composant a aussi un garde-fou).
 */
export function claimSessionPath(storage: KeyValueStorage, path: string): boolean {
  try {
    const raw = storage.getItem(SESSION_PATHS_KEY);
    let list: string[] = [];
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.filter((item): item is string => typeof item === "string");
      }
    }
    if (list.includes(path)) return false;
    list.push(path);
    storage.setItem(SESSION_PATHS_KEY, JSON.stringify(list.slice(-200)));
    return true;
  } catch {
    return true;
  }
}

function boundedUtm(utm: UtmParams): UtmParams {
  return {
    source: utm.source.slice(0, 64),
    ...(utm.medium ? { medium: utm.medium.slice(0, 64) } : {}),
    ...(utm.campaign ? { campaign: utm.campaign.slice(0, 128) } : {}),
    ...(utm.content ? { content: utm.content.slice(0, 128) } : {}),
  };
}

function encodeUtmReferrer(utm: UtmParams): string {
  return `utm:${JSON.stringify(utm)}`;
}

/** Construit la ligne à insérer, ou null si la page ne doit pas être comptée. */
export function buildPageViewInsert(input: {
  pathname: string;
  search: string;
  referrer: string;
  visitorId: string;
  userAgent: string;
}): PageViewInsert | null {
  if (!input.pathname || input.pathname.startsWith("/admin")) return null;
  if (isObviousBotUserAgent(input.userAgent)) return null;

  const path = input.pathname.slice(0, 299);
  if (!path) return null;

  const utm = parseUtmFromSearch(input.search);
  const referrer = utm
    ? encodeUtmReferrer(boundedUtm(utm))
    : input.referrer
      ? input.referrer.slice(0, 500)
      : null;

  const device = deviceTypeFromUserAgent(input.userAgent);

  return {
    path,
    referrer,
    visitor_id: input.visitorId.slice(0, 64),
    device_type: device,
  };
}
