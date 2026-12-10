import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aremitiDayUrls, vaearaiDayIndex } from "./ferry-firebase";
import { firebaseDayIndex, tahitiCalendar } from "./ferry-day-index";
import { tahitiClock as scheduleClock } from "./ferry-schedule";

/**
 * Preuves Firebase du 10/12/2026 (dateBegin, heure de Tahiti) :
 * clé 0 = lundi 7, clé 3 = jeudi 10, clé 4 = vendredi 11, clé 6 = dimanche 13.
 * Aremiti et Vaeara'i utilisent le même index. L'ancien code Aremiti prenait
 * le jour JavaScript (jeudi = 4) et lisait donc le vendredi.
 */
const WEEK = [
  ["2026-12-07T22:00:00.000Z", 0, 7, "Lundi", "2026-W50"],
  ["2026-12-08T22:00:00.000Z", 1, 8, "Mardi", "2026-W50"],
  ["2026-12-09T22:00:00.000Z", 2, 9, "Mercredi", "2026-W50"],
  ["2026-12-10T17:48:00.000Z", 3, 10, "Jeudi", "2026-W50"],
  ["2026-12-11T22:00:00.000Z", 4, 11, "Vendredi", "2026-W50"],
  ["2026-12-12T22:00:00.000Z", 5, 12, "Samedi", "2026-W50"],
  ["2026-12-13T22:00:00.000Z", 6, 13, "Dimanche", "2026-W50"],
] as const;

describe("index Firebase lundi = 0", () => {
  for (const [iso, index, dayOfMonth, label, week] of WEEK) {
    it(`${label} : clé ${index}, pas le jour JavaScript`, () => {
      const now = new Date(iso);
      const cal = tahitiCalendar(now);

      assert.equal(cal.day, dayOfMonth, label);
      assert.equal(cal.month, 12, label);
      assert.equal(cal.year, 2026, label);
      assert.equal(cal.dayIndex, index, label);
      assert.equal(firebaseDayIndex(now), index, label);
      assert.equal(vaearaiDayIndex(now), index, label);
      assert.equal(cal.weekKey, week, label);
      assert.equal(scheduleClock(now).dayKey, label);
      assert.equal(cal.nowMin, scheduleClock(now).nowMin, label);

      const urls = aremitiDayUrls(now);
      assert.match(urls.toMoorea, new RegExp(`/Calendar/2026/50/MOZ/${index}\\.json$`));
      assert.match(urls.toTahiti, new RegExp(`/Calendar/2026/50/PPT/${index}\\.json$`));
    });
  }

  it("le jeudi 10 décembre 2026 à 7h48 heure de Tahiti n'est pas la clé 4", () => {
    const now = new Date("2026-12-10T17:48:00.000Z");
    assert.equal(tahitiCalendar(now).nowMin, 7 * 60 + 48);
    assert.equal(firebaseDayIndex(now), 3);
    assert.notEqual(firebaseDayIndex(now), 4);
    assert.match(aremitiDayUrls(now).toMoorea, /\/MOZ\/3\.json$/);
  });

  it("reste au dimanche juste avant le lundi, heure de Tahiti et non UTC", () => {
    const sundayNight = new Date("2026-12-14T09:30:00.000Z");
    const cal = tahitiCalendar(sundayNight);
    assert.equal(cal.day, 13);
    assert.equal(cal.dayIndex, 6);
    assert.equal(cal.weekKey, "2026-W50");

    const monday = new Date("2026-12-14T10:30:00.000Z");
    const next = tahitiCalendar(monday);
    assert.equal(next.day, 14);
    assert.equal(next.dayIndex, 0);
    assert.equal(next.weekKey, "2026-W51");
    assert.equal(vaearaiDayIndex(monday), 0);
    assert.match(aremitiDayUrls(monday).toMoorea, /\/2026\/51\/MOZ\/0\.json$/);
  });
});
