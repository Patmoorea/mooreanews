import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  activePhenomenaFromTimelaps,
  buildMeteoVigilanceSnapshot,
  METEO_VIGILANCE_MOOREA_PAGE,
  vigilanceAlertTitle,
  vigilanceLocalLevel,
  vigilanceNeedsAlert,
  type VigilanceMaxColorResponse,
  type VigilanceTimelapsResponse,
} from "./meteo-vigilance";
import {
  isOfficialMeteoVigilanceAlert,
  planMeteoVigilanceSync,
  type VigilanceAlertRef,
} from "./meteo-vigilance-sync";

const NOW = 1_797_001_300;
const BEGIN = 1_797_001_200;
const END = 1_797_087_600;

const MISLEADING =
  /maritime\s*\/\s*archipel|houle\s*\/\s*littoral|carte terrestre/i;

function timelaps(
  domainId: string,
  colors: Record<number, number>,
): VigilanceTimelapsResponse {
  return {
    update_time: BEGIN,
    end_validity_time: END,
    domain_id: domainId,
    timelaps: Object.entries(colors).map(([id, color]) => ({
      phenomenon_id: Number(id),
      timelaps_items: [{ begin_time: BEGIN, end_time: END, color_id: color }],
    })),
  };
}

function maxColor(
  domainId: string,
  max: number,
  subs: { domain_id: string; max_color_id: number }[],
): VigilanceMaxColorResponse {
  return {
    update_time: BEGIN,
    end_validity_time: END,
    domain_id: domainId,
    max_color_id: max,
    subdomains_max_color: subs,
  };
}

/** Situation en ligne : Marquises jaunes Orages, Îles du Vent vertes. */
function marquisesOragesIlesDuVentVertes() {
  return buildMeteoVigilanceSnapshot({
    nowSec: NOW,
    vigilance: maxColor("VIGI987", 2, [
      { domain_id: "VIGI987-01", max_color_id: 2 },
      { domain_id: "VIGI987-02", max_color_id: 2 },
      { domain_id: "VIGI987-14", max_color_id: 1 },
      { domain_id: "VIGI987-14-50", max_color_id: 1 },
      { domain_id: "VIGI987-14-51", max_color_id: 1 },
      { domain_id: "VIGI987-14-52", max_color_id: 1 },
    ]),
    localTimelaps: timelaps("VIGI987-14", { 1: 1, 2: 1, 3: 1, 9: 1 }),
    cyclone: maxColor("CYCL987", 1, [
      { domain_id: "CYCL987-01", max_color_id: 1 },
      { domain_id: "CYCL987-14", max_color_id: 1 },
    ]),
  });
}

function ilesDuVentOragesJaune() {
  return buildMeteoVigilanceSnapshot({
    nowSec: NOW,
    vigilance: maxColor("VIGI987", 2, [
      { domain_id: "VIGI987-01", max_color_id: 1 },
      { domain_id: "VIGI987-02", max_color_id: 1 },
      { domain_id: "VIGI987-14", max_color_id: 2 },
      { domain_id: "VIGI987-14-50", max_color_id: 2 },
      { domain_id: "VIGI987-14-01", max_color_id: 2 },
    ]),
    localTimelaps: timelaps("VIGI987-14", { 1: 1, 2: 1, 3: 2, 9: 1 }),
    cyclone: null,
  });
}

function officialAlert(id: string, active = true): VigilanceAlertRef {
  return {
    id,
    active,
    type: "meteo",
    title: "Vigilance Jaune — Orages (jaune)",
    details:
      "Bulletin Météo-France Polynésie · Soyez attentif.\n<!--vigilance-sync:1|2|null|3:2-->",
    source_url: METEO_VIGILANCE_MOOREA_PAGE,
    urgent: false,
  };
}

describe("vigilance Moorea — Marquises jaunes, Îles du Vent vertes", () => {
  it("ignore le timelaps national VIGI987 (Orages jaune)", () => {
    const national = timelaps("VIGI987", { 1: 1, 2: 1, 3: 2, 9: 1 });
    assert.deepEqual(activePhenomenaFromTimelaps(national, NOW), []);
    const local = timelaps("VIGI987-14", { 3: 1 });
    assert.deepEqual(activePhenomenaFromTimelaps(local, NOW), []);
  });

  it("niveau 1 vert, 0 phénomène Moorea, aucune alerte créée", () => {
    const snapshot = marquisesOragesIlesDuVentVertes();

    assert.equal(snapshot.nationalMaxColorId, 2);
    assert.equal(snapshot.mooreaMaxColorId, 1);
    assert.equal(snapshot.levelName, "verte");
    assert.equal(vigilanceLocalLevel(snapshot), 1);
    assert.equal(snapshot.activePhenomena.length, 0);
    assert.equal(vigilanceNeedsAlert(snapshot), false);
    assert.doesNotMatch(snapshot.publicSummary, /Orages|Jaune/);
    assert.doesNotMatch(snapshot.publicSummary, MISLEADING);
    assert.doesNotMatch(snapshot.details, MISLEADING);
    assert.match(snapshot.publicSummary, /Tahiti et Moorea/);

    const plan = planMeteoVigilanceSync(snapshot, [
      officialAlert("officielle-1"),
      officialAlert("officielle-2"),
      {
        id: "article",
        active: true,
        type: "meteo",
        title: "Fortes pluies signalées par un article",
        details: "dépêche",
        source_url: "https://example.com/actualite",
        urgent: false,
      },
    ]);

    assert.equal(plan.action, "clear");
    if (plan.action === "clear") {
      assert.deepEqual(plan.ids, ["officielle-1", "officielle-2"]);
    }
    assert.equal(
      planMeteoVigilanceSync(snapshot, []).action,
      "unchanged",
    );
  });
});

describe("vigilance Moorea — Îles du Vent en jaune", () => {
  it("crée une alerte Orages qui nomme Tahiti et Moorea", () => {
    const snapshot = ilesDuVentOragesJaune();

    assert.equal(vigilanceLocalLevel(snapshot), 2);
    assert.equal(snapshot.levelName, "jaune");
    assert.equal(snapshot.activePhenomena.length, 1);
    assert.equal(snapshot.activePhenomena[0]?.label, "Orages");
    assert.equal(vigilanceNeedsAlert(snapshot), true);

    const title = vigilanceAlertTitle(snapshot);
    assert.match(title, /Jaune/);
    assert.match(title, /Orages/);
    assert.match(title, /Îles du Vent/);
    assert.match(title, /Tahiti et Moorea/);
    assert.match(snapshot.details, /Zone : Îles du Vent \(Tahiti et Moorea\)/);
    assert.doesNotMatch(snapshot.publicSummary, MISLEADING);
    assert.doesNotMatch(snapshot.details, MISLEADING);

    const plan = planMeteoVigilanceSync(snapshot, []);
    assert.equal(plan.action, "create");
    if (plan.action === "create") {
      assert.match(plan.title, /Tahiti et Moorea/);
      assert.match(plan.title, /Orages/);
    }
  });

  it("nomme une sous-zone Moorea quand l'archipel entier n'est pas coloré", () => {
    const snapshot = buildMeteoVigilanceSnapshot({
      nowSec: NOW,
      vigilance: maxColor("VIGI987", 2, [
        { domain_id: "VIGI987-14", max_color_id: 1 },
        { domain_id: "VIGI987-14-50", max_color_id: 2 },
      ]),
      localTimelaps: timelaps("VIGI987-14", { 3: 2 }),
      cyclone: null,
    });
    assert.equal(vigilanceNeedsAlert(snapshot), true);
    assert.match(vigilanceAlertTitle(snapshot), /Moorea Est/);
    assert.match(vigilanceAlertTitle(snapshot), /Orages/);
  });
});

describe("cyclone — seulement s'il concerne Moorea", () => {
  it("un cyclone national sans sous-zone Moorea ne crée pas d'alerte", () => {
    const snapshot = buildMeteoVigilanceSnapshot({
      nowSec: NOW,
      vigilance: maxColor("VIGI987", 1, [
        { domain_id: "VIGI987-14", max_color_id: 1 },
      ]),
      localTimelaps: timelaps("VIGI987-14", { 3: 1 }),
      cyclone: maxColor("CYCL987", 4, [
        { domain_id: "CYCL987-01", max_color_id: 4 },
      ]),
    });
    assert.equal(snapshot.cycloneMaxColorId, null);
    assert.equal(vigilanceNeedsAlert(snapshot), false);
  });

  it("un cyclone aux Marquises ne crée pas d'alerte", () => {
    const snapshot = buildMeteoVigilanceSnapshot({
      nowSec: NOW,
      vigilance: maxColor("VIGI987", 1, [
        { domain_id: "VIGI987-14", max_color_id: 1 },
      ]),
      localTimelaps: timelaps("VIGI987-14", { 1: 1, 3: 1, 9: 1 }),
      cyclone: maxColor("CYCL987", 4, [
        { domain_id: "CYCL987-01", max_color_id: 4 },
        { domain_id: "CYCL987-14", max_color_id: 1 },
      ]),
    });
    assert.equal(snapshot.cycloneMaxColorId, 1);
    assert.equal(vigilanceNeedsAlert(snapshot), false);
    assert.equal(vigilanceLocalLevel(snapshot), 1);
  });

  it("un cyclone sur CYCL987-14 crée une alerte qui nomme la zone", () => {
    const snapshot = buildMeteoVigilanceSnapshot({
      nowSec: NOW,
      vigilance: maxColor("VIGI987", 1, [
        { domain_id: "VIGI987-14", max_color_id: 1 },
      ]),
      localTimelaps: timelaps("VIGI987-14", { 3: 1 }),
      cyclone: maxColor("CYCL987", 3, [
        { domain_id: "CYCL987-01", max_color_id: 1 },
        { domain_id: "CYCL987-14", max_color_id: 3 },
      ]),
    });
    assert.equal(snapshot.cycloneMaxColorId, 3);
    assert.equal(vigilanceNeedsAlert(snapshot), true);
    assert.equal(vigilanceLocalLevel(snapshot), 3);
    const plan = planMeteoVigilanceSync(snapshot, []);
    assert.equal(plan.action, "create");
    if (plan.action === "create") {
      assert.match(plan.title, /cyclone/i);
      assert.match(plan.title, /Tahiti et Moorea/);
    }
  });
});

describe("alerte officielle vs article", () => {
  it("ne classe pas un article météo comme vigilance officielle", () => {
    assert.equal(
      isOfficialMeteoVigilanceAlert({
        type: "meteo",
        title: "Vigilance jaune aux Marquises",
        details: "dépêche",
        source_url: "https://example.com/actualite",
      }),
      false,
    );
    assert.equal(isOfficialMeteoVigilanceAlert(officialAlert("x")), true);
  });
});
