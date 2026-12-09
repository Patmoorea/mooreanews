import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { MOOREA_PHARMACIES } from "../data/pharmacies-moorea";
import { SOCIAL } from "./constants";
import type { Restaurant } from "./content-types";
import { localBusinessJsonLd, webSiteJsonLd } from "./seo";
import {
  BUS_DESCRIPTION,
  BUS_TITLE,
  FERRY_SCHEDULE_DESCRIPTION,
  FERRY_SCHEDULE_TITLE,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  HOSPITAL_AFAREAITU_DESCRIPTION,
  HOSPITAL_AFAREAITU_TITLE,
  PAQUEBOTS_DESCRIPTION,
  PAQUEBOTS_TITLE,
  PHARMACY_AFAREAITU_DESCRIPTION,
  PHARMACY_AFAREAITU_TITLE,
  PHARMACY_HAAPITI_DESCRIPTION,
  PHARMACY_HAAPITI_TITLE,
  RESTAURANTS_DESCRIPTION,
  RESTAURANTS_TITLE,
  SANTE_GARDE_DESCRIPTION,
  SANTE_GARDE_TITLE,
  TITLE_MAX,
  busUpdatedOn,
  formatLongDate,
  healthPlaceJsonLd,
  infoPageSeo,
  restaurantJsonLd,
  restaurantPageSeo,
} from "./seo-ctr";

const restaurants = JSON.parse(
  readFileSync(new URL("../../data/restaurants.json", import.meta.url), "utf8"),
) as Restaurant[];

const infos = JSON.parse(
  readFileSync(new URL("../../data/info-pratiques.json", import.meta.url), "utf8"),
) as { slug: string; phone?: string; address?: string; hours?: string }[];

function bySlug(slug: string): Restaurant {
  const restaurant = restaurants.find((item) => item.slug === slug);
  assert.ok(restaurant, slug);
  return restaurant;
}

function expectMeta(title: string, description: string) {
  assert.ok(title.length <= TITLE_MAX, `${title.length} ${title}`);
  assert.ok(
    description.length >= DESCRIPTION_MIN && description.length <= DESCRIPTION_MAX,
    `${description.length} ${description}`,
  );
}

describe("titres et descriptions CTR", () => {
  it("reste dans les limites pour les pages ciblées", () => {
    const mahana = restaurantPageSeo(bySlug("snack-mahana"));
    const maitai = restaurantPageSeo(bySlug("snack-moorea-maitai"));
    const tamahau = restaurantPageSeo(bySlug("chez-tama-hau"));
    assert.ok(mahana && maitai && tamahau);
    expectMeta(mahana.title, mahana.description);
    expectMeta(maitai.title, maitai.description);
    expectMeta(tamahau.title, tamahau.description);
    assert.equal(tamahau.h1, tamahau.title);
    assert.match(tamahau.title, /^Chez Tamahau,/);
    assert.match(tamahau.description, /Tama Hau/);
    assert.doesNotMatch(mahana.title, /menu/);
    assert.match(mahana.title, /horaires, adresse/);
    assert.equal(maitai.title.length <= TITLE_MAX, true);

    expectMeta(RESTAURANTS_TITLE, RESTAURANTS_DESCRIPTION);
    expectMeta(PHARMACY_HAAPITI_TITLE, PHARMACY_HAAPITI_DESCRIPTION);
    expectMeta(PHARMACY_AFAREAITU_TITLE, PHARMACY_AFAREAITU_DESCRIPTION);
    expectMeta(HOSPITAL_AFAREAITU_TITLE, HOSPITAL_AFAREAITU_DESCRIPTION);
    expectMeta(BUS_TITLE, BUS_DESCRIPTION);
    expectMeta(FERRY_SCHEDULE_TITLE, FERRY_SCHEDULE_DESCRIPTION);
    assert.match(FERRY_SCHEDULE_TITLE, /Horaires ferry Tahiti Moorea/);
    expectMeta(PAQUEBOTS_TITLE, PAQUEBOTS_DESCRIPTION);
    expectMeta(SANTE_GARDE_TITLE, SANTE_GARDE_DESCRIPTION);
    assert.match(SANTE_GARDE_TITLE, /Médecins/);
    assert.match(SANTE_GARDE_DESCRIPTION, /pharmacies/);
  });

  it("reprend les téléphones et horaires déjà publiés", () => {
    const haapiti = MOOREA_PHARMACIES.find((item) => item.infoSlug === "pharmacie-haapiti");
    const afareaitu = MOOREA_PHARMACIES.find(
      (item) => item.infoSlug === "pharmacie-afareaitu",
    );
    const hopital = infos.find((item) => item.slug === "hopital-afareaitu");
    assert.ok(haapiti && afareaitu && hopital?.phone);
    assert.match(PHARMACY_HAAPITI_DESCRIPTION, /40 56 41 16/);
    assert.match(PHARMACY_AFAREAITU_DESCRIPTION, /40 56 35 47/);
    assert.match(HOSPITAL_AFAREAITU_DESCRIPTION, /40 55 22 22/);
    assert.equal(infoPageSeo("pharmacie-haapiti")?.addressLocality, haapiti.district);
    assert.equal(infoPageSeo("pharmacie-afareaitu")?.addressLocality, afareaitu.district);
    assert.equal(infoPageSeo("hopital-afareaitu")?.kind, "Hospital");
    assert.equal(infoPageSeo("pharmacie-tran-paopao"), null);
  });

  it("ajoute menu au titre seulement s'il tient en 60 caractères", () => {
    const maitai = {
      ...bySlug("snack-moorea-maitai"),
      menuDuJour: "Poisson cru et plat du jour",
    };
    const seo = restaurantPageSeo(maitai);
    assert.ok(seo);
    assert.ok(seo.title.length <= TITLE_MAX);
    assert.match(seo.title, /menu/);
  });
});

describe("JSON-LD", () => {
  it("n'émet un Restaurant qu'avec les champs connus", () => {
    const mahana = bySlug("snack-mahana");
    const data = restaurantJsonLd(mahana, "https://www.mooreanews.com/restaurants/snack-mahana", "Snack Mahana");
    assert.equal(data["@type"], "Restaurant");
    assert.equal(data.telephone, "40 56 27 18");
    assert.equal("hasMenu" in data, false);
    assert.equal("geo" in data, false);
    assert.equal("sameAs" in data, false);

    const tamahau = bySlug("chez-tama-hau");
    const tamahauLd = restaurantJsonLd(
      tamahau,
      "https://www.mooreanews.com/restaurants/chez-tama-hau",
      "Chez Tamahau",
    );
    assert.equal(tamahauLd.name, "Chez Tamahau");
    assert.ok(Array.isArray(tamahauLd.alternateName));
    assert.ok((tamahauLd.alternateName as string[]).includes("Tama Hau"));

    const withoutPhone = restaurantJsonLd(
      { ...mahana, phone: "  ", openingHours: undefined, address: "" },
      "https://www.mooreanews.com/restaurants/snack-mahana",
      "Snack Mahana",
    );
    assert.equal("telephone" in withoutPhone, false);
    assert.equal("openingHours" in withoutPhone, false);
    assert.equal("address" in withoutPhone, false);
  });

  it("distingue Pharmacy et Hospital", () => {
    const pharmacy = healthPlaceJsonLd({
      kind: "Pharmacy",
      name: "Pharmacie Haapiti",
      url: "https://www.mooreanews.com/infos-pratiques/pharmacie-haapiti",
      telephone: "40 56 41 16",
      streetAddress: "PK 26,9, Tiahura",
      addressLocality: "Tiahura",
      openingHours: "Lun–ven 8h00–16h30",
    });
    assert.equal(pharmacy["@type"], "Pharmacy");
    assert.equal("sameAs" in pharmacy, false);

    const hospital = healthPlaceJsonLd({
      kind: "Hospital",
      name: "Hôpital d'Afareaitu",
      url: "https://www.mooreanews.com/infos-pratiques/hopital-afareaitu",
      telephone: "",
      streetAddress: "PK 10, Afareaitu",
      addressLocality: "Afareaitu",
    });
    assert.equal(hospital["@type"], "Hospital");
    assert.equal("telephone" in hospital, false);
    assert.equal("openingHours" in hospital, false);
  });
});

describe("sameAs de l'accueil", () => {
  it("ajoute le canal et le bot Telegram à côté de Facebook", () => {
    const graph = webSiteJsonLd()["@graph"] as Array<Record<string, unknown>>;
    const organization = graph.find((node) => node["@type"] === "NewsMediaOrganization");
    const sameAs = organization?.sameAs as string[];
    assert.ok(sameAs.includes(SOCIAL.facebook));
    assert.ok(sameAs.includes(SOCIAL.telegram));
    assert.ok(sameAs.includes(SOCIAL.telegramBot));
    assert.ok(sameAs.indexOf(SOCIAL.telegram) > sameAs.indexOf(SOCIAL.facebook));
    assert.equal(sameAs.some((url) => /t\.me\/PatMoorea/i.test(url)), false);
    const local = localBusinessJsonLd();
    const localSameAs = local.sameAs as string[];
    assert.ok(localSameAs.includes(SOCIAL.facebook));
    assert.ok(localSameAs.includes(SOCIAL.telegram));
    assert.ok(localSameAs.includes(SOCIAL.telegramBot));
  });
});

describe("date des horaires de bus", () => {
  it("prend la date du fichier, pas l'horloge", () => {
    assert.equal(busUpdatedOn("2026-09-02"), "2026-09-02");
    assert.equal(formatLongDate("2026-09-02"), "2 septembre 2026");
    assert.equal(busUpdatedOn("pas une date").length, 10);
  });
});
