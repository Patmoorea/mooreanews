import assert from "node:assert/strict";
import { describe, it } from "node:test";
import rawSchedules from "../../data/ferries-schedules.json";
import scheduleMeta from "../../data/ferries-schedules.meta.json";
import { computeNextDepartures, departureLabel, freshenFerryMinutes } from "./ferries";
import {
  companyLabel,
  crossingsForDay,
  ferryCopyStatus,
  formatMinutesUntil,
  scheduleCompanies,
  tahitiClock,
  upcomingForClock,
  weekSchedule,
  type DayKey,
} from "./ferry-schedule";

/** Mardi 8 décembre 2026, 13:40 à Tahiti (UTC−10). */
const TUESDAY_1340 = new Date("2026-12-08T23:40:00.000Z");

describe("horloge Tahiti", () => {
  it("place le 8 décembre 2026 23:40 UTC sur mardi 13h40", () => {
    const clock = tahitiClock(TUESDAY_1340);
    assert.equal(clock.dayKey, "Mardi");
    assert.equal(clock.nowMin, 13 * 60 + 40);
  });

  it("passe au mercredi à minuit heure de Tahiti", () => {
    const clock = tahitiClock(new Date("2026-12-09T10:00:00.000Z"));
    assert.equal(clock.dayKey, "Mercredi");
    assert.equal(clock.nowMin, 0);
  });
});

describe("prochains départs", () => {
  it("à 13h40 un mardi, ignore les départs du matin et garde l'après-midi", () => {
    const live = upcomingForClock(tahitiClock(TUESDAY_1340));
    const times = live.fromMoorea.map((row) => row.time);

    assert.equal(live.isNextDay, false);
    assert.equal(live.dayKey, "Mardi");
    assert.equal(times.includes("06h15"), false);
    assert.equal(times.includes("07h00"), false);
    assert.equal(times.includes("09h00"), false);
    assert.equal(times.includes("11h35"), false);
    assert.equal(live.fromMoorea[0]?.time, "15h25");
    assert.equal(live.fromMoorea[0]?.companyLabel, "Aremiti Express");
    assert.equal(live.fromMoorea[0]?.minutesUntil, 105);
    assert.equal(formatMinutesUntil(105), "dans 1h45");

    const tahitiTimes = live.fromTahiti.map((row) => row.time);
    assert.equal(tahitiTimes[0], "14h25");
    assert.equal(tahitiTimes.includes("08h00"), false);
    assert.equal(tahitiTimes.includes("11h15"), false);
    assert.equal(live.fromTahiti[0]?.minutesUntil, 45);
  });

  it("ne coupe plus la journée aux huit premiers départs du matin", () => {
    const data = computeNextDepartures(null, "horaires-tahiti.com (cache)", TUESDAY_1340);
    assert.equal(data.source, "unavailable");

    const bundled = computeNextDepartures(
      // null is covered above; the bundled file is the default of getBundled via week data
      {
        compagnies: {
          Aremiti: {
            MooreaVersTahiti: {
              Mardi: ["06:15", "07:00", "09:00", "11:35", "13:25", "15:25", "16:15", "17:15", "18:00"],
            },
          },
        },
      },
      "horaires-tahiti.com (cache)",
      TUESDAY_1340,
    );
    const times = bundled.fromMoorea.map((row) => row.time);
    assert.deepEqual(times, ["15h25", "16h15", "17h15", "18h00"]);
    assert.equal(bundled.dayKey, "Mardi");

    const staleMorning = freshenFerryMinutes(
      {
        ...bundled,
        fromMoorea: [
          {
            time: "06h15",
            company: "Aremiti Express",
            duration: "30 min",
            minutesUntil: 0,
            timeMinutes: 6 * 60 + 15,
          },
          ...bundled.fromMoorea,
        ],
        fetchedAt: "2026-12-08T16:15:00.000Z",
      },
      TUESDAY_1340,
    );
    assert.equal(
      staleMorning.fromMoorea.some((row) => row.time === "06h15"),
      false,
    );
    assert.equal(staleMorning.fromMoorea[0]?.time, "15h25");
    assert.equal(staleMorning.fromMoorea[0]?.minutesUntil, 105);
  });

  it("après le dernier bateau, propose le lendemain", () => {
    const sundayNight = tahitiClock(new Date("2026-12-07T05:30:00.000Z"));
    assert.equal(sundayNight.dayKey, "Dimanche");
    assert.equal(sundayNight.nowMin, 19 * 60 + 30);

    const live = upcomingForClock(sundayNight);
    assert.equal(live.isNextDay, true);
    assert.equal(live.calendarDay, "Dimanche");
    assert.equal(live.dayKey, "Lundi");
    assert.equal(live.fromMoorea[0]?.time, "05h00");
    assert.equal(live.fromMoorea[0]?.companyLabel, "Vaeara'i");
    assert.equal(live.fromMoorea[0]?.minutesUntil, 9 * 60 + 30);
  });
});

describe("semaine complète", () => {
  it("couvre les deux sens et les compagnies du fichier local", () => {
    const week = weekSchedule();
    assert.deepEqual(
      week.map((day) => day.dayKey),
      ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
    );

    const labels = scheduleCompanies();
    assert.deepEqual(labels, ["Aremiti Express", "Tauati Ferry", "Vaeara'i"]);
    assert.equal(companyLabel("Tauati Ferry"), "Tauati Ferry");
    assert.equal(companyLabel("Aremiti Express"), "Aremiti Express");
    assert.equal(
      departureLabel({
        time: "10h30",
        company: "Aremiti Express",
        duration: "30 min",
        minutesUntil: 10,
        vessel: "Aremiti 6",
      }),
      "Aremiti 6",
    );
    assert.equal(
      departureLabel({
        time: "10h30",
        company: "Tauati Ferry",
        duration: "45 min",
        minutesUntil: 10,
        vessel: "tauati-hydro",
      }),
      "Tauati Ferry",
    );
    assert.equal(
      departureLabel({
        time: "06h10",
        company: "Vaeara'i",
        duration: "50 min",
        minutesUntil: 10,
        vessel: "VAEARAI MOZ0",
      }),
      "Vaeara'i",
    );

    for (const day of week) {
      assert.ok(day.fromTahiti.length > 0, `${day.dayKey} Papeete → Moorea`);
      assert.ok(day.fromMoorea.length > 0, `${day.dayKey} Moorea → Papeete`);
    }

    const saturday = week.find((day) => day.dayKey === "Samedi");
    assert.ok(saturday);
    assert.equal(
      saturday.fromTahiti.some((row) => row.companyLabel === "Vaeara'i"),
      false,
    );
    assert.equal(
      saturday.fromMoorea.some((row) => row.companyLabel === "Aremiti Express"),
      true,
    );
  });

  it("ne garde pas les mentions « pas de rotation »", () => {
    const saturday = crossingsForDay(
      {
        compagnies: {
          "Vaeara'i": {
            TahitiVersMoorea: { Samedi: ["Pas de rotation"] },
            MooreaVersTahiti: { Samedi: ["08:15"] },
          },
        },
      },
      "Samedi",
    );
    assert.equal(saturday.fromTahiti.length, 0);
    assert.equal(saturday.fromMoorea[0]?.time, "08h15");
  });

  it("reproduit exactement les heures du The.json embarqué", () => {
    const week = weekSchedule();
    const clockTimes = (values: string[] | undefined) =>
      (values ?? [])
        .filter((value) => /^\d{1,2}:\d{2}$/.test(value.trim()))
        .map((value) => {
          const [hour, minute] = value.trim().split(":");
          return `${hour.padStart(2, "0")}h${minute}`;
        });

    for (const day of week) {
      for (const [name, data] of Object.entries(rawSchedules.compagnies)) {
        const shown = (direction: "fromTahiti" | "fromMoorea") =>
          day[direction].filter((row) => row.company === name).map((row) => row.time);
        assert.deepEqual(
          shown("fromTahiti"),
          clockTimes(data.TahitiVersMoorea?.[day.dayKey as DayKey]),
          `${name} ${day.dayKey} Papeete → Moorea`,
        );
        assert.deepEqual(
          shown("fromMoorea"),
          clockTimes(data.MooreaVersTahiti?.[day.dayKey as DayKey]),
          `${name} ${day.dayKey} Moorea → Papeete`,
        );
      }
    }

    assert.equal(
      rawSchedules.compagnies["Aremiti Express"].TahitiVersMoorea.Lundi[0],
      "05:15",
    );
  });
});

describe("fraîcheur de la copie", () => {
  it("affiche la date et refuse de présenter une copie de plus de 7 jours comme celle du jour", () => {
    const fresh = ferryCopyStatus(new Date(scheduleMeta.fetchedAt));
    assert.equal(fresh.stale, false);
    assert.match(fresh.label, /horaires-tahiti.com/);
    assert.match(fresh.label, /relevé le/);
    assert.doesNotMatch(fresh.label, /en direct|actuels/i);

    const expired = ferryCopyStatus(
      new Date(Date.parse(scheduleMeta.fetchedAt) + 8 * 24 * 60 * 60 * 1000),
    );
    assert.equal(expired.stale, true);
    assert.match(expired.label, /plus de 7 jours/);
    assert.match(expired.label, /pas le fichier en ligne du jour/);
  });
});
