import type { Restaurant } from "@/lib/content-types";
import { getRestaurantPriceLevelDisplay } from "@/lib/content-labels";
import { toAbsoluteMediaUrl } from "@/lib/seo";

/** Titre Google : sous 60 caractères, description entre 140 et 155. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 140;
export const DESCRIPTION_MAX = 155;

export const RESTAURANTS_TITLE = "Restaurants à Moorea : la liste complète 2026";
export const RESTAURANTS_DESCRIPTION =
  "Restaurants à Moorea : snacks, cuisine locale, pizza, brunch et roulottes, avec adresses, horaires et quartiers. L'annuaire MooreaNews 2026.";

export const PHARMACY_HAAPITI_TITLE =
  "Pharmacie Haapiti (Moorea) : adresse, téléphone, horaires";
export const PHARMACY_HAAPITI_DESCRIPTION =
  "Pharmacie Haapiti à Tiahura, PK 26,9 (île de Moorea). Téléphone 40 56 41 16. Lun–ven 8h00–16h30, samedi 9h00–12h30, dimanche et fériés 8h00–10h00.";

export const PHARMACY_AFAREAITU_TITLE =
  "Pharmacie Afareaitu (Moorea) : adresse, téléphone, horaires";
export const PHARMACY_AFAREAITU_DESCRIPTION =
  "Pharmacie Moorea-Afareaitu, PK 8,7 côté montagne (Moorea). Tél. 40 56 35 47. Lun–ven 6h30–18h30, samedi 7h30–13h30, dimanche et fériés 7h30–11h30.";

export const HOSPITAL_AFAREAITU_TITLE =
  "Hôpital Afareaitu (Moorea) : adresse, téléphone, horaires";
export const HOSPITAL_AFAREAITU_DESCRIPTION =
  "Hôpital d'Afareaitu à Moorea, PK 10 : urgences 24h/24, consultations et maternité. Tél. 40 55 22 22. Établissement hospitalier principal de l'île.";

export const FERRY_SCHEDULE_TITLE =
  "Horaires ferry Tahiti Moorea : Aremiti Express";
export const FERRY_SCHEDULE_DESCRIPTION =
  "Horaires ferry Tahiti Moorea : Aremiti Express (base Aremiti), Tauati Ferry et Vaeara'i (horaires-tahiti.com). Papeete–Vaiare, deux sens, toute la semaine.";

export const BUS_TITLE = "Horaires bus Moorea 2026 : lignes, tarifs, arrêts";
export const BUS_DESCRIPTION =
  "Horaires bus Moorea 2026 : 4 lignes J.RUTA, Tiahura–Vaiare, du lundi au samedi. Tarifs 150 F et 300 F selon l'âge. Pas de service le dimanche.";

export const PAQUEBOTS_TITLE =
  "Paquebots à Papeete et Moorea : calendrier des escales 2026";
export const PAQUEBOTS_DESCRIPTION =
  "Paquebots à Papeete et Moorea : calendrier des escales 2026, arrivées, départs et quais. Prévisions du Port autonome de Papeete (Cook et Opunohu).";

export const SANTE_GARDE_TITLE = "Médecins et pharmacies de garde à Moorea";
export const SANTE_GARDE_DESCRIPTION =
  "Médecins et pharmacies de garde à Moorea, week-end et jours fériés. Horaires des pharmacies et tableau de l'Ordre des médecins. DSP 40 47 01 44.";

export const GARDE_PAGE_HREF = "/sante-garde";
export const GARDE_PAGE_LABEL = "Médecins et pharmacies de garde à Moorea";

export const INFO_CTR_LINKS = [
  {
    slug: "pharmacie-haapiti",
    href: "/infos-pratiques/pharmacie-haapiti",
    label: "Pharmacie Haapiti : adresse, téléphone, horaires",
  },
  {
    slug: "pharmacie-afareaitu",
    href: "/infos-pratiques/pharmacie-afareaitu",
    label: "Pharmacie Afareaitu : adresse, téléphone, horaires",
  },
  {
    slug: "hopital-afareaitu",
    href: "/infos-pratiques/hopital-afareaitu",
    label: "Hôpital d'Afareaitu : adresse, téléphone, urgences",
  },
] as const;

const MAHANA_DESCRIPTION =
  "Snack Mahana à Moorea (Paopao, face au débarcadère) : poisson cru, chao men, plat du jour 1500 XPF. Mar–sam 11h–14h, fermé dimanche et lundi.";
const MAITAI_DESCRIPTION =
  "Snack Moorea Maïtaï à Maharepa, à côté du Manava (Moorea) : cuisine locale et plats du jour, ouvert 7j/7 de 11h à 21h. Téléphone 87 27 19 19.";
const TAMAHAU_DESCRIPTION =
  "Chez Tamahau (Tama Hau) à Tiahura, Moorea : cuisine locale et internationale, terrasse face au lagon. Ouvert mar–dim, 11h–22h. Tél. 87 79 85 08.";

export type CtrRestaurantId = "mahana" | "maitai" | "tamahau";

type InfoCtrSlug =
  | "pharmacie-haapiti"
  | "pharmacie-afareaitu"
  | "hopital-afareaitu";

export type InfoPageSeo = {
  title: string;
  description: string;
  h1: string;
  kind: "Pharmacy" | "Hospital";
  addressLocality: string;
};

export type RestaurantPageSeo = {
  title: string;
  description: string;
  h1: string;
  publicName: string;
};

function foldName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function ctrRestaurantId(name: string): CtrRestaurantId | null {
  const folded = foldName(name);
  if (folded.includes("tamahau") || folded.includes("tama hau")) return "tamahau";
  if (folded.includes("maitai")) return "maitai";
  if (folded.includes("mahana")) return "mahana";
  return null;
}

export function restaurantCtrTitle(
  displayName: string,
  facts: { menu: boolean; hours: boolean; address: boolean },
): string {
  const bits = [
    facts.menu ? "menu" : null,
    facts.hours ? "horaires" : null,
    facts.address ? "adresse" : null,
  ].filter((bit): bit is string => bit != null);
  const base = `${displayName}, restaurant à Moorea`;
  for (let count = bits.length; count >= 0; count -= 1) {
    const used = bits.slice(0, count);
    const title = used.length > 0 ? `${base} : ${used.join(", ")}` : base;
    if (title.length <= TITLE_MAX) return title;
  }
  return base.length <= TITLE_MAX ? base : base.slice(0, TITLE_MAX).trim();
}

function restaurantCtrDescription(id: CtrRestaurantId): string {
  switch (id) {
    case "mahana":
      return MAHANA_DESCRIPTION;
    case "maitai":
      return MAITAI_DESCRIPTION;
    case "tamahau":
      return TAMAHAU_DESCRIPTION;
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}

export function restaurantPublicName(name: string): string {
  if (ctrRestaurantId(name) === "tamahau") return "Chez Tamahau";
  return name.trim();
}

export function restaurantPageSeo(restaurant: Restaurant): RestaurantPageSeo | null {
  const id = ctrRestaurantId(restaurant.name);
  if (!id) return null;
  const publicName = restaurantPublicName(restaurant.name);
  const title = restaurantCtrTitle(publicName, {
    menu: Boolean(restaurant.menuDuJour?.trim()),
    hours: Boolean(restaurant.openingHours?.trim()),
    address: Boolean(restaurant.address?.trim()),
  });
  const description = restaurantCtrDescription(id);
  return { title, description, h1: title, publicName };
}

function infoCtrSlug(slug: string): InfoCtrSlug | null {
  switch (slug) {
    case "pharmacie-haapiti":
    case "pharmacie-afareaitu":
    case "hopital-afareaitu":
      return slug;
    default:
      return null;
  }
}

function infoSeoForSlug(slug: InfoCtrSlug): InfoPageSeo {
  switch (slug) {
    case "pharmacie-haapiti":
      return {
        title: PHARMACY_HAAPITI_TITLE,
        description: PHARMACY_HAAPITI_DESCRIPTION,
        h1: PHARMACY_HAAPITI_TITLE,
        kind: "Pharmacy",
        addressLocality: "Tiahura",
      };
    case "pharmacie-afareaitu":
      return {
        title: PHARMACY_AFAREAITU_TITLE,
        description: PHARMACY_AFAREAITU_DESCRIPTION,
        h1: PHARMACY_AFAREAITU_TITLE,
        kind: "Pharmacy",
        addressLocality: "Afareaitu",
      };
    case "hopital-afareaitu":
      return {
        title: HOSPITAL_AFAREAITU_TITLE,
        description: HOSPITAL_AFAREAITU_DESCRIPTION,
        h1: HOSPITAL_AFAREAITU_TITLE,
        kind: "Hospital",
        addressLocality: "Afareaitu",
      };
    default: {
      const exhaustive: never = slug;
      return exhaustive;
    }
  }
}

export function infoPageSeo(slug: string): InfoPageSeo | null {
  const known = infoCtrSlug(slug);
  if (!known) return null;
  return infoSeoForSlug(known);
}

export function busUpdatedOn(value: string | undefined): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date().toISOString().slice(0, 10);
}

export function formatLongDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00-10:00`).toLocaleDateString("fr-FR", {
    timeZone: "Pacific/Tahiti",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function busPageJsonLd(input: {
  title: string;
  description: string;
  url: string;
  dateModified: string;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: input.title,
    description: input.description,
    url: input.url,
    dateModified: input.dateModified,
  };
}

function compact(entries: Array<[string, unknown]>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (value == null) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

function tamahauAlternateNames(
  restaurant: Restaurant,
  publicName: string,
): string[] | undefined {
  if (ctrRestaurantId(restaurant.name) !== "tamahau") {
    const stored = restaurant.name.trim();
    return stored && stored !== publicName ? [stored] : undefined;
  }
  const names = new Set<string>();
  const stored = restaurant.name.trim();
  if (stored && stored !== publicName) names.add(stored);
  names.add("Tama Hau");
  names.delete(publicName);
  return names.size > 0 ? [...names] : undefined;
}

export function restaurantJsonLd(
  restaurant: Restaurant,
  pageUrl: string,
  publicName: string,
): Record<string, unknown> {
  const menu = restaurant.menuDuJour?.trim();
  const website = restaurant.website?.trim();
  const image = toAbsoluteMediaUrl(restaurant.image);
  const hasGeo =
    typeof restaurant.lat === "number" &&
    Number.isFinite(restaurant.lat) &&
    typeof restaurant.lon === "number" &&
    Number.isFinite(restaurant.lon);
  const street = restaurant.address?.trim();

  return compact([
    ["@context", "https://schema.org"],
    ["@type", "Restaurant"],
    ["name", publicName],
    ["alternateName", tamahauAlternateNames(restaurant, publicName)],
    ["description", restaurant.description?.trim()],
    ["url", pageUrl],
    ["image", image],
    ["telephone", restaurant.phone?.trim()],
    ["servesCuisine", restaurant.cuisine?.length ? restaurant.cuisine : undefined],
    [
      "priceRange",
      getRestaurantPriceLevelDisplay(restaurant.priceLevel).schemaPriceRange,
    ],
    ["sameAs", website && website !== pageUrl ? [website] : undefined],
    [
      "address",
      street
        ? {
            "@type": "PostalAddress",
            streetAddress: street,
            addressLocality: restaurant.district,
            addressRegion: "Moorea",
            addressCountry: "PF",
          }
        : undefined,
    ],
    ["openingHours", restaurant.openingHours?.trim()],
    [
      "hasMenu",
      menu
        ? { "@type": "Menu", name: "Menu du jour", description: menu }
        : undefined,
    ],
    [
      "geo",
      hasGeo
        ? {
            "@type": "GeoCoordinates",
            latitude: restaurant.lat,
            longitude: restaurant.lon,
          }
        : undefined,
    ],
  ]);
}

export function healthPlaceJsonLd(input: {
  kind: "Pharmacy" | "Hospital";
  name: string;
  description?: string;
  url: string;
  telephone?: string;
  streetAddress?: string;
  addressLocality?: string;
  openingHours?: string;
}): Record<string, unknown> {
  const street = input.streetAddress?.trim();
  return compact([
    ["@context", "https://schema.org"],
    ["@type", input.kind],
    ["name", input.name],
    ["description", input.description?.trim()],
    ["url", input.url],
    ["telephone", input.telephone?.trim()],
    ["openingHours", input.openingHours?.trim()],
    [
      "address",
      street
        ? {
            "@type": "PostalAddress",
            streetAddress: street,
            ...(input.addressLocality?.trim()
              ? { addressLocality: input.addressLocality.trim() }
              : {}),
            addressRegion: "Moorea",
            addressCountry: "PF",
          }
        : undefined,
    ],
  ]);
}
