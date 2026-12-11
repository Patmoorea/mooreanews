import assert from "node:assert/strict";
import { describe, it } from "node:test";
import bundledSnapshot from "../../data/ferry-companies.json";
import { firebaseDayIndex } from "./ferry-day-index";
import {
  DAY_KEYS,
  FERRY_COMPANY_NAMES,
  TAUATI_LIMITED_NOTE,
  addIsoDays,
  asSnapshot,
  buildTauatiWeek,
  buildWeek,
  canonicalImageUrl,
  disruptionFromStatus,
  extractTauatiPosters,
  isApetahiOnlyTitle,
  parseTauatiDay,
  formatMinutesUntil,
  inForceTauatiGrid,
  readActiveNotices,
  tahitiCivil,
  tauatiGrids,
  publicAremitiWeeks,
  upcomingSails,
  type FerrySnapshot,
  type ScheduledTrip,
} from "./ferry-companies";

/** Jeudi 10 décembre 2026, 08h02 à Tahiti (18h02 UTC). */
const THURSDAY_0802 = new Date("2026-12-10T18:02:00.000Z");

function trip(time: string, status?: number, vessel?: string): ScheduledTrip {
  const row: ScheduledTrip = { time };
  if (status != null) row.status = status;
  if (vessel) row.vessel = vessel;
  return row;
}

describe("calendrier de Tahiti", () => {
  it("place le 10 décembre 2026 18h02 UTC sur jeudi 08h02, semaine 50, lundi = 0", () => {
    const civil = tahitiCivil(THURSDAY_0802);
    assert.equal(civil.dayKey, "Jeudi");
    assert.equal(civil.nowMin, 8 * 60 + 2);
    assert.equal(civil.isoDate, "2026-12-10");
    assert.equal(civil.mondayIndex, 3);
    assert.equal(civil.mondayIndex, firebaseDayIndex(THURSDAY_0802));
    assert.equal(civil.isoWeek, 50);
    assert.equal(civil.isoWeekYear, 2026);
    assert.equal(addIsoDays(civil.isoDate, -civil.mondayIndex), "2026-12-07");
  });
});

describe("lecture Firebase", () => {
  it("lit le jeudi en clé 3 et laisse un samedi vide s'il est publié vide", () => {
    const moz = {
      3: [{ timeBegin: 5 * 3600 + 40 * 60, origin: "PPT", destination: "MOZ", status: 0, vessel: " Aremiti 6 " }],
      5: [],
    };
    const ppt = {
      3: [{ timeBegin: 6 * 3600 + 30 * 60, origin: "MOZ", destination: "PPT", status: 3 }],
      5: [{ timeBegin: 20 * 3600 + 25 * 60, origin: "MOZ", destination: "PPT", status: 0 }],
    };
    const week = buildWeek({ year: 2026, isoWeek: 50, monday: "2026-12-07", moz, ppt });
    assert.ok(week);
    assert.equal(week.days.Jeudi?.fromTahiti?.[0]?.time, "05:40");
    assert.equal(week.days.Jeudi?.fromTahiti?.[0]?.vessel, "Aremiti 6");
    assert.equal(week.days.Jeudi?.fromMoorea?.[0]?.time, "06:30");
    assert.deepEqual(week.days.Samedi?.fromTahiti, []);
    assert.equal(week.days.Samedi?.fromMoorea?.[0]?.time, "20:25");
    assert.equal(week.days.Lundi, undefined);
  });

  it("ne garde que les annonces actives", () => {
    const notices = readActiveNotices({
      a: { active: false, date: 2, title: "Ancienne", text: "non" },
      b: { active: true, date: 1_700_000_000_000, title: "  Info  ", text: "texte" },
      c: { active: true, date: 1_800_000_000_000, title: "Plus récente", text: "suite" },
    });
    assert.deepEqual(
      notices.map((notice) => notice.title),
      ["Plus récente", "Info"],
    );
  });
});

describe("statuts", () => {
  it("ne présente pas le code 3 comme un retard", () => {
    assert.equal(disruptionFromStatus(3), null);
    assert.equal(disruptionFromStatus(0), null);
    assert.equal(disruptionFromStatus(4), "cancelled");
    assert.equal(disruptionFromStatus(1), "delayed");
    assert.equal(disruptionFromStatus(2), "boarding");
  });
});

describe("prochains départs", () => {
  it("à 08h02 ignore les départs passés et les traversées annulées", () => {
    const snapshot: FerrySnapshot = {
      generatedAt: THURSDAY_0802.toISOString(),
      companies: {
        aremiti: {
          id: "aremiti",
          name: FERRY_COMPANY_NAMES.aremiti,
          sourceUrl: "https://example.test",
          sourceLabel: "test",
          fetchedAt: THURSDAY_0802.toISOString(),
          weeks: [
            {
              year: 2026,
              isoWeek: 50,
              monday: "2026-12-07",
              days: {
                Jeudi: {
                  fromTahiti: [
                    trip("05:40", 3),
                    trip("08:00", 3),
                    trip("10:30", 0),
                    trip("12:25", 4),
                  ],
                  fromMoorea: [trip("06:30", 3), trip("09:00", 0)],
                },
              },
            },
          ],
        },
      },
    };
    const sails = upcomingSails(snapshot, THURSDAY_0802);
    const tahiti = sails.filter((sail) => sail.direction === "tahiti-moorea");
    const moorea = sails.filter((sail) => sail.direction === "moorea-tahiti");
    assert.deepEqual(
      tahiti.map((sail) => sail.time),
      ["10:30"],
    );
    assert.equal(tahiti[0]?.companyName, "Aremiti Express");
    assert.equal(tahiti[0]?.minutesUntil, 2 * 60 + 28);
    assert.equal(formatMinutesUntil(148), "dans 2h28");
    assert.equal(moorea[0]?.time, "09:00");
    assert.equal(moorea[0]?.laterDay, false);
  });
});

describe("Tauati Ferry", () => {
  const posters = [
    {
      label: "Horaires habituels",
      url: "https://tuateaferries.com/app/uploads/2026/01/Horaires-Tauati-9-Fev.jpg",
    },
    {
      label: "A partir du 14 Décembre",
      url: "https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg",
    },
  ];

  it("retrouve le mardi 05h40 et 10h00 limités sur l'affiche habituelle", () => {
    const grid = inForceTauatiGrid(posters, "2026-12-08");
    assert.equal(grid?.label, "Horaires habituels");
    const tahiti = grid?.days.Mardi.fromTahiti?.find((row) => row.time === "05:40");
    const moorea = grid?.days.Mardi.fromMoorea?.find((row) => row.time === "10:00");
    assert.equal(tahiti?.note, TAUATI_LIMITED_NOTE);
    assert.equal(moorea?.note, TAUATI_LIMITED_NOTE);
  });

  it("bascule le 14 décembre sur les nouveaux départs de l'affiche", () => {
    assert.equal(inForceTauatiGrid(posters, "2026-12-13")?.appliesFrom, "2026-02-09");
    const grid = inForceTauatiGrid(posters, "2026-12-14");
    assert.equal(grid?.appliesFrom, "2026-12-14");
    const moorea = grid?.days.Lundi.fromMoorea?.map((row) => row.time);
    const tahiti = grid?.days.Lundi.fromTahiti?.map((row) => row.time);
    assert.equal(moorea?.[0], "05:00");
    assert.equal(grid?.days.Lundi.fromMoorea?.[0]?.nouveau, true);
    assert.ok(tahiti?.includes("06:10"));
    assert.ok(tahiti?.includes("17:15"));
    assert.equal(tahiti?.includes("05:40"), false);
  });

  it("n'invente pas de grille si l'image publiée n'est plus celle qui a été lue", () => {
    const grids = tauatiGrids(
      [{ label: "Nouvelle affiche", url: "https://tuateaferries.com/app/uploads/2026/12/autre.jpg" }],
      "2026-12-10",
    );
    assert.deepEqual(grids, []);
    assert.equal(inForceTauatiGrid(undefined, "2026-12-10"), null);
  });

  it("extrait les deux onglets Tauati et ignore une autre compagnie", () => {
    const html = `
      <h1>Horaires du Tauati Ferry</h1>
      <div class="nav"><ul class="nav-tabs">
        <li><a href="#tab-habituel"><h4 class="fusion-tab-heading">Horaires habituels</h4></a></li>
        <li><a href="#tab-14"><h4 class="fusion-tab-heading">A partir du 14 Décembre</h4></a></li>
      </ul></div>
      <div id="tab-habituel"><img data-orig-file="https://i0.wp.com/tuateaferries.com/app/uploads/2026/01/Horaires-Tauati-9-Fev.jpg?fit=1&amp;ssl=1" /></div>
      <div id="tab-14"><img data-orig-file="https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg?fit=1" /></div>
      <h1>Horaires de l&#8217;Apetahi Express</h1>
      <div class="nav"><ul class="nav-tabs">
        <li><a href="#tab-ae"><h4 class="fusion-tab-heading">Horaires habituels</h4></a></li>
      </ul></div>
      <div id="tab-ae"><img data-orig-file="https://tuateaferries.com/app/uploads/2026/12/Apetahi.jpg" /></div>
    `;
    const posters = extractTauatiPosters(html);
    assert.deepEqual(
      posters.map((poster) => poster.url),
      [
        "https://tuateaferries.com/app/uploads/2026/01/Horaires-Tauati-9-Fev.jpg",
        "https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg",
      ],
    );
    assert.equal(
      canonicalImageUrl("https://example.com/horaire.jpg"),
      null,
    );
  });
});

describe("Tauati Ferry base", () => {
  it("un jour null ne déclenche pas le repli affiche", () => {
    const week = buildTauatiWeek({
      year: 2026,
      isoWeek: 52,
      monday: "2026-12-21",
      mooreaToTahiti: [null, null, null, null, null, [{ timeBegin: 8 * 3600 + 15 * 60, status: 0, vessel: "tauati-125-2" }], null],
      tahitiToMoorea: [null, null, null, null, null, null, null],
      posters: [
        {
          label: "A partir du 14 Décembre",
          url: "https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg",
        },
      ],
    });
    assert.equal(week?.source, "firebase");
    assert.deepEqual(week?.days.Vendredi?.fromMoorea, []);
    assert.deepEqual(week?.days.Vendredi?.fromTahiti, []);
    assert.equal(week?.days.Samedi?.fromMoorea?.[0]?.time, "08:15");
    assert.equal(
      week?.days.Samedi?.fromMoorea?.some((trip) => trip.time === "05:45"),
      false,
    );
  });

  it("une semaine absente des deux sens reprend l'affiche, et le navire hydro garde la mention", () => {
    const missing = buildTauatiWeek({
      year: 2026,
      isoWeek: 51,
      monday: "2026-12-14",
      mooreaToTahiti: null,
      tahitiToMoorea: null,
      posters: [
        {
          label: "A partir du 14 Décembre",
          url: "https://tuateaferries.com/app/uploads/2026/12/Horaires-TF-14-dec.jpg",
        },
      ],
    });
    assert.equal(missing?.source, "posters");
    assert.equal(missing?.days.Lundi?.fromMoorea?.[0]?.time, "05:00");
    const hydro = parseTauatiDay({
      timeBegin: 6 * 3600 + 10 * 60,
      status: 0,
      vessel: "tauati-hydro",
    });
    assert.equal(hydro[0]?.note, TAUATI_LIMITED_NOTE);
    assert.equal(disruptionFromStatus(3), null);
  });

  it("ne présente pas une annonce seulement Apetahi Express comme Tauati Ferry", () => {
    assert.equal(isApetahiOnlyTitle("APETAHI EXPRESS – Infos clients"), true);
    assert.equal(isApetahiOnlyTitle("Nouveau planning Tauati Ferry"), false);
    assert.equal(isApetahiOnlyTitle("Tauati Ferry et Apetahi Express"), false);
    assert.equal(isApetahiOnlyTitle("Modification d'horaires"), false);
  });
});

describe("copie embarquée", () => {
  it("contient les trois compagnies sans remplacer un horaire manquant", () => {
    const snapshot = asSnapshot(bundledSnapshot);
    assert.equal(snapshot.companies.aremiti?.name, "Aremiti Express");
    assert.equal(snapshot.companies.tauati?.name, "Tauati Ferry");
    assert.equal(snapshot.companies.vaearai?.name, "Vaeara'i");
    assert.ok((snapshot.companies.aremiti?.weeks?.length ?? 0) >= 3);
    assert.ok((snapshot.companies.vaearai?.weeks?.length ?? 0) >= 3);
    const tauati = snapshot.companies.tauati;
    assert.ok((tauati?.weeks?.length ?? 0) >= 3);
    assert.equal(tauati?.weeks?.every((week) => week.source === "firebase"), true);
    const week50 = tauati?.weeks?.find((week) => week.isoWeek === 50);
    const sunday = week50?.days.Dimanche?.fromTahiti?.map((trip) => trip.time);
    assert.ok(sunday?.includes("19:30"));
    const week52 = tauati?.weeks?.find((week) => week.isoWeek === 52);
    assert.deepEqual(week52?.days.Vendredi?.fromTahiti, []);
    assert.deepEqual(week52?.days.Vendredi?.fromMoorea, []);
    const saturdayMoorea = week52?.days.Samedi?.fromMoorea?.map((trip) => trip.time) ?? [];
    assert.equal(saturdayMoorea.includes("05:45"), false);
    assert.equal(saturdayMoorea.includes("15:00"), false);
    const titles = (tauati?.notices ?? []).map((notice) => notice.title);
    assert.ok(titles.some((title) => title.includes("Nouveau planning Tauati Ferry")));
    assert.equal(titles.some((title) => isApetahiOnlyTitle(title)), false);
  });
});

describe("navires Aremiti", () => {
  it("ramène les suffixes au nom public et ne touche pas Vaeara'i", () => {
    const snapshot = asSnapshot({
      generatedAt: THURSDAY_0802.toISOString(),
      companies: {
        aremiti: {
          id: "aremiti",
          name: FERRY_COMPANY_NAMES.aremiti,
          sourceUrl: "https://example.test",
          sourceLabel: "test",
          fetchedAt: THURSDAY_0802.toISOString(),
          weeks: [
            {
              year: 2026,
              isoWeek: 50,
              monday: "2026-12-07",
              days: {
                Jeudi: {
                  fromTahiti: [
                    trip("05:40", 3, "Aremiti 5-26v"),
                    trip("10:30", 0, "Aremiti 6-4V"),
                  ],
                  fromMoorea: [trip("09:00", 0, "Aremiti 6-3v")],
                },
              },
            },
          ],
        },
        vaearai: {
          id: "vaearai",
          name: FERRY_COMPANY_NAMES.vaearai,
          sourceUrl: "https://example.test",
          sourceLabel: "test",
          fetchedAt: THURSDAY_0802.toISOString(),
          weeks: [
            {
              year: 2026,
              isoWeek: 50,
              monday: "2026-12-07",
              days: {
                Jeudi: {
                  fromTahiti: [trip("06:10", 0, "VAEARAI MOZ0")],
                },
              },
            },
          ],
        },
      },
    });
    const thursday = snapshot.companies.aremiti?.weeks?.[0]?.days.Jeudi;
    assert.equal(thursday?.fromTahiti?.[0]?.vessel, "Aremiti 5");
    assert.equal(thursday?.fromTahiti?.[1]?.vessel, "Aremiti 6");
    assert.equal(thursday?.fromMoorea?.[0]?.vessel, "Aremiti 6");
    assert.equal(
      snapshot.companies.vaearai?.weeks?.[0]?.days.Jeudi?.fromTahiti?.[0]?.vessel,
      "VAEARAI MOZ0",
    );
    const next = upcomingSails(snapshot, THURSDAY_0802).find(
      (sail) => sail.companyId === "aremiti" && sail.direction === "tahiti-moorea",
    );
    assert.equal(next?.companyName, "Aremiti Express");
    assert.equal(next?.time, "10:30");
    assert.equal(next?.vessel, "Aremiti 6");
    assert.equal(
      publicAremitiWeeks([
        {
          year: 2026,
          isoWeek: 50,
          monday: "2026-12-07",
          days: { Lundi: { fromTahiti: [trip("05:15", 0, "Aremiti 6-6v")] } },
        },
      ])[0]?.days.Lundi?.fromTahiti?.[0]?.vessel,
      "Aremiti 6",
    );
  });

  it("la copie embarquée n'affiche plus de suffixe technique Aremiti", () => {
    const snapshot = asSnapshot(bundledSnapshot);
    const ships = new Set<string>();
    for (const week of snapshot.companies.aremiti?.weeks ?? []) {
      for (const day of Object.values(week.days)) {
        for (const row of [...(day?.fromTahiti ?? []), ...(day?.fromMoorea ?? [])]) {
          if (!row.vessel) continue;
          assert.match(row.vessel, /^Aremiti [56]$/, row.vessel);
          ships.add(row.vessel);
        }
      }
    }
    assert.equal(ships.has("Aremiti 5"), true);
    assert.equal(ships.has("Aremiti 6"), true);
    const vaearai = snapshot.companies.vaearai?.weeks?.[0]?.days.Lundi?.fromTahiti?.[0]?.vessel;
    assert.match(vaearai ?? "", /VAEARAI/);
  });
});

describe("noms des compagnies", () => {
  it("conserve les trois noms exacts", () => {
    assert.deepEqual(Object.values(FERRY_COMPANY_NAMES), [
      "Aremiti Express",
      "Tauati Ferry",
      "Vaeara'i",
    ]);
    assert.equal(DAY_KEYS[3], "Jeudi");
    const parsed = asSnapshot({
      generatedAt: "2026-12-10T00:00:00.000Z",
      companies: {
        vaearai: {
          id: "vaearai",
          name: "Autre nom",
          sourceUrl: "https://example.test",
          sourceLabel: "x",
          fetchedAt: "2026-12-10T00:00:00.000Z",
        },
      },
    });
    assert.equal(parsed.companies.vaearai, undefined);
  });
});
