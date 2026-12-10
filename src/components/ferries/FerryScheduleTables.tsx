"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ferryBookingUrl } from "@/lib/constants";
import { displayedWeek, displayedWeekAnchor, type DisplayDay } from "@/lib/aremiti-schedule";
import {
  DAY_KEYS,
  directionTitle,
  type Crossing,
  type DayKey,
  type Direction,
} from "@/lib/ferry-schedule";
import { FerryDisruptionBadge } from "@/components/ferries/FerryDisruption";
import { FerryDayBadge, FerryNextHint } from "@/components/ferries/FerryLive";
import { FerrySourceNote } from "@/components/ferries/FerrySourceNote";

const COMPANY_LINKS: { label: string; company: string }[] = [
  { label: "Aremiti Express", company: "Aremiti Express" },
  { label: "Tauati Ferry", company: "Tauati Ferry" },
  { label: "Vaeara'i", company: "Vaeara'i" },
];

export function FerryScheduleTables() {
  const [days, setDays] = useState<DisplayDay[]>(() => displayedWeekAnchor());
  useEffect(() => {
    const update = () => setDays(displayedWeek(new Date()));
    update();
    const id = window.setInterval(update, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const companies = [...new Set(days.flatMap((day) =>
    [...day.fromMoorea, ...day.fromTahiti].map((row) => row.companyLabel),
  ))].sort((a, b) => a.localeCompare(b, "fr"));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 rounded-3xl border border-ocean-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ocean-700">
          Compagnies : {companies.join(", ")}. Les deux sens, toute la semaine.
        </p>
        <ul className="flex flex-wrap gap-2">
          {COMPANY_LINKS.map((item) => (
            <li key={item.company}>
              <a
                href={ferryBookingUrl(item.company)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded-full border border-ocean-200 bg-ocean-50 px-3 py-1.5 text-xs font-semibold text-ocean-800 hover:bg-ocean-100"
              >
                Billetterie {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <nav aria-label="Jours de la semaine" className="flex gap-2 overflow-x-auto pb-1">
        {DAY_KEYS.map((day) => (
          <a
            key={day}
            href={`#ferry-${day.toLowerCase()}`}
            className="shrink-0 rounded-full border border-ocean-200 bg-white px-3 py-1.5 text-sm font-semibold text-ocean-800 hover:bg-ocean-50"
          >
            {day}
          </a>
        ))}
      </nav>

      {days.map((day) => (
        <section
          key={day.dayKey}
          id={`ferry-${day.dayKey.toLowerCase()}`}
          className="scroll-mt-36 rounded-3xl border border-ocean-100 bg-white p-4 shadow-sm sm:p-6 md:scroll-mt-44"
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl text-ocean-950">{day.dayKey}</h2>
            {day.dateLabel ? (
              <span className="text-sm font-medium text-ocean-600">{day.dateLabel}</span>
            ) : null}
            <FerryDayBadge dayKey={day.dayKey} />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <DirectionTable
              dayKey={day.dayKey}
              direction="Moorea to Tahiti"
              rows={day.fromMoorea}
            />
            <DirectionTable
              dayKey={day.dayKey}
              direction="Tahiti to Moorea"
              rows={day.fromTahiti}
            />
          </div>
        </section>
      ))}

      <FerrySourceNote />
      <p className="text-xs leading-relaxed text-ocean-500">
        Une mention qui n&apos;est pas une heure (par exemple « aucune rotation »)
        n&apos;est pas un départ.{" "}
        <Link href="/guides/ferry-tahiti-moorea" className="font-semibold text-lagon-700 hover:underline">
          Guide de la traversée
        </Link>
        .
      </p>
    </div>
  );
}

function DirectionTable({
  dayKey,
  direction,
  rows,
}: {
  dayKey: DayKey;
  direction: Direction;
  rows: Crossing[];
}) {
  const title = directionTitle(direction);
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ocean-700">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="rounded-2xl bg-ocean-50 px-3 py-3 text-sm text-ocean-600">
          Pas de rotation.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[16rem] text-left text-sm">
            <caption className="sr-only">
              {title}, {dayKey}
            </caption>
            <thead>
              <tr className="border-b border-ocean-100 text-[11px] uppercase tracking-wide text-ocean-500">
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Heure
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Compagnie
                </th>
                <th scope="col" className="py-2 font-semibold">
                  Durée
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.time}-${row.company}-${index}`}
                  className="border-b border-ocean-50 last:border-0"
                >
                  <td className="py-2 pr-3 font-bold tabular-nums text-ocean-950">
                    <span className={row.disruption === "cancelled" ? "line-through" : undefined}>
                      {row.time}
                    </span>
                    <FerryDisruptionBadge disruption={row.disruption} />
                    <FerryNextHint
                      dayKey={dayKey}
                      direction={direction}
                      time={row.time}
                      company={row.company}
                    />
                  </td>
                  <td className="py-2 pr-3 text-ocean-800" title={row.company}>
                    {row.companyLabel}
                  </td>
                  <td className="py-2 text-ocean-600">{row.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
