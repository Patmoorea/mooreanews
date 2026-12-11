import assert from "node:assert/strict";
import { describe, it } from "node:test";
import snapshotFile from "../../data/aremiti-schedules.json";
import { DAY_KEYS } from "./ferry-schedule";
import { ferryStatusFromFirebaseCode } from "./ferry-live-status";
import { aremitiShipName } from "./aremiti-vessel";
import {
  AREMITI_COMPANY,
  displayedUpcoming,
  displayedWeek,
  ferrySourceNote,
  type AremitiSnapshot,
} from "./aremiti-schedule";
import type { FerryScheduleRaw } from "./ferry-schedule";

const THURSDAY = new Date("2026-12-10T18:00:00.000Z");
const SUNDAY_NIGHT = new Date("2026-12-14T05:30:00.000Z");

const RAW: FerryScheduleRaw = {
  compagnies: {
    "Aremiti Express": {
      meta: { dureeTrajet: "25-30 min" },
      TahitiVersMoorea: { Jeudi: ["05:40", "08:00"], Lundi: ["05:15"] },
      MooreaVersTahiti: { Jeudi: ["05:00"], Lundi: ["05:10"], Dimanche: ["18:00"] },
    },
    "Tauati Ferry": {
      meta: { dureeTrajet: "45 min" },
      TahitiVersMoorea: { Jeudi: ["06:25"], Lundi: ["16:30"] },
      MooreaVersTahiti: { Jeudi: ["12:00"], Dimanche: ["17:30"] },
    },
    "Vaeara'i": {
      meta: { dureeTrajet: "50 min" },
      TahitiVersMoorea: { Jeudi: ["06:10"] },
      MooreaVersTahiti: { Jeudi: ["05:00"], Lundi: ["05:00"] },
    },
  },
};

function snapshot(weeks: AremitiSnapshot["weeks"], ok = true): AremitiSnapshot {
  return {
    ok,
    source: "https://aremiti.example",
    fetchedAt: "2026-12-10T17:50:00.000Z",
    anchorWeek: "2026-W50",
    weeks,
  };
}

const FIREBASE = snapshot({
  "2026-W50": {
    Jeudi: {
      date: "2026-12-10",
      TahitiVersMoorea: [
        { time: "09:40", status: 0, vessel: "Aremiti 5-26v" },
        { time: "11:00", status: 4, vessel: "Aremiti 6-6v" },
        { time: "12:00", status: 3, vessel: "Aremiti 6-4V" },
      ],
      MooreaVersTahiti: [{ time: "10:05", status: 1, vessel: " Aremiti 5 " }],
    },
    Dimanche: {
      date: "2026-12-13",
      TahitiVersMoorea: [{ time: "18:00", status: 0 }],
      MooreaVersTahiti: [{ time: "17:00", status: 0 }],
    },
    Lundi: {
      date: "2026-12-07",
      TahitiVersMoorea: [{ time: "05:15", status: 0 }],
      MooreaVersTahiti: [],
    },
  },
  "2026-W51": {
    Lundi: {
      date: "2026-12-14",
      TahitiVersMoorea: [{ time: "06:45", status: 0 }],
      MooreaVersTahiti: [{ time: "06:20", status: 0 }],
    },
  },
});

describe("horaires Aremiti depuis la base", () => {
  it("remplace seulement Aremiti Express, et garde l'annulation visible", () => {
    const thursday = displayedWeek(THURSDAY, FIREBASE, RAW).find((day) => day.dayKey === "Jeudi");
    assert.ok(thursday);
    assert.match(thursday.dateLabel ?? "", /10/);
    assert.match(thursday.dateLabel ?? "", /décembre/);

    const tahiti = thursday.fromTahiti.map((row) => `${row.time}|${row.companyLabel}|${row.disruption ?? "-"}`);
    assert.deepEqual(tahiti, [
      "06h25|Tauati Ferry|-",
      "06h10|Vaeara'i|-",
      "09h40|Aremiti 5|-",
      "11h00|Aremiti 6|cancelled",
      "12h00|Aremiti 6|-",
    ].sort());
    assert.equal(
      thursday.fromTahiti.find((row) => row.time === "09h40")?.company,
      AREMITI_COMPANY,
    );
    assert.equal(tahiti.includes("05h40|Aremiti Express|-"), false);
    assert.equal(
      thursday.fromTahiti.some((row) => row.companyLabel === "Terevau"),
      false,
    );
    assert.equal(
      thursday.fromMoorea.find((row) => row.company === AREMITI_COMPANY)?.disruption,
      "delayed",
    );
    assert.equal(ferryStatusFromFirebaseCode(3), null);
    assert.equal(ferryStatusFromFirebaseCode(4), "cancelled");
  });

  it("revient à horaires-tahiti.com si la base est injoignable", () => {
    const missed = snapshot({}, false);
    const thursday = displayedWeek(THURSDAY, missed, RAW).find((day) => day.dayKey === "Jeudi");
    const fallback = thursday?.fromTahiti.filter((row) => row.company === AREMITI_COMPANY) ?? [];
    assert.deepEqual(
      fallback.map((row) => row.time),
      ["05h40", "08h00"],
    );
    assert.equal(fallback.every((row) => row.companyLabel === "Aremiti Express"), true);
    const note = ferrySourceNote(THURSDAY, missed);
    assert.equal(note.aremiti, "horaires-tahiti");
    assert.match(note.label, /base Aremiti injoignable/);
    assert.match(note.label, /horaires-tahiti.com/);
    assert.match(note.label, /Tauati Ferry et Vaeara'i/);
    assert.doesNotMatch(note.label, /Terevau/);
  });

  it("dit la source et la date quand la copie Firebase est là", () => {
    const note = ferrySourceNote(THURSDAY, FIREBASE);
    assert.equal(note.aremiti, "firebase");
    assert.match(note.label, /Aremiti Express : base Aremiti, relevé le/);
    assert.match(note.label, /Tauati Ferry et Vaeara'i : horaires-tahiti.com, relevé le/);
    assert.doesNotMatch(note.label, /injoignable/);
  });

  it("le dimanche soir, le lendemain Aremiti vient de la semaine suivante", () => {
    const live = displayedUpcoming(SUNDAY_NIGHT, FIREBASE, RAW);
    assert.equal(live.isNextDay, true);
    assert.equal(live.dayKey, "Lundi");
    assert.equal(
      live.fromTahiti.find((row) => row.company === AREMITI_COMPANY)?.time,
      "06h45",
    );
    assert.equal(
      live.fromTahiti.find((row) => row.company === "Tauati Ferry")?.time,
      "16h30",
    );
    assert.equal(live.fromMoorea.find((row) => row.company === "Vaeara'i")?.time, "05h00");
  });
});

describe("nom public du navire", () => {
  it("suit la règle officielle : Aremiti 6 si le champ le contient, sinon Aremiti 5", () => {
    assert.equal(aremitiShipName("Aremiti 6-6v"), "Aremiti 6");
    assert.equal(aremitiShipName("Aremiti 6-3v"), "Aremiti 6");
    assert.equal(aremitiShipName("Aremiti 6-4V"), "Aremiti 6");
    assert.equal(aremitiShipName(" Aremiti 6 "), "Aremiti 6");
    assert.equal(aremitiShipName("Aremiti 5-26v"), "Aremiti 5");
    assert.equal(aremitiShipName("autre"), "Aremiti 5");
    assert.equal(aremitiShipName(""), null);
    assert.equal(aremitiShipName(undefined), null);
  });
});

describe("copie Aremiti embarquée", () => {
  it("ne contient pas le nom Terevau et, si elle est lisible, couvre sept jours", () => {
    const file = snapshotFile as AremitiSnapshot;
    assert.equal(JSON.stringify(file).includes("Terevau"), false);
    if (!file.ok || !file.anchorWeek) return;
    const week = file.weeks[file.anchorWeek];
    assert.ok(week);
    const ships = new Set<string>();
    for (const day of DAY_KEYS) {
      assert.ok(week?.[day], day);
      assert.match(week?.[day]?.date ?? "", /^\d{4}-\d{2}-\d{2}$/);
      const trips = [
        ...(week?.[day]?.TahitiVersMoorea ?? []),
        ...(week?.[day]?.MooreaVersTahiti ?? []),
      ];
      for (const trip of trips) {
        assert.match(trip.vessel ?? "", /^Aremiti [56]$/, `${day} ${trip.time}`);
        if (trip.vessel) ships.add(trip.vessel);
      }
    }
    assert.equal(ships.has("Aremiti 5"), true);
    assert.equal(ships.has("Aremiti 6"), true);
  });
});
