"use client";

import Link from "next/link";
import { Ship, Ticket } from "lucide-react";
import { ferryBookingUrl } from "@/lib/constants";
import {
  directionTitle,
  formatMinutesUntil,
  type TimedCrossing,
} from "@/lib/ferry-schedule";
import { FerryDisruptionBadge } from "@/components/ferries/FerryDisruption";
import { useFerryLive } from "@/components/ferries/FerryLive";
import { FerrySourceNote } from "@/components/ferries/FerrySourceNote";

const VISIBLE = 4;

export function FerryCard() {
  const live = useFerryLive();
  const loading = live === null;
  const moorea = (live?.fromMoorea ?? []).slice(0, VISIBLE);
  const tahiti = (live?.fromTahiti ?? []).slice(0, VISIBLE);

  return (
    <div
      id="ferries-du-jour"
      className="flex h-full min-w-0 flex-col rounded-3xl border border-ocean-100 bg-white p-4 shadow-[var(--shadow-tropical)] sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-ocean-500 to-ocean-700 text-white">
            <Ship size={18} aria-hidden />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg leading-none text-ocean-900">Ferries</h3>
            <p className="mt-0.5 text-[10px] uppercase tracking-widest text-lagon-600">
              Tahiti ↔ Moorea
            </p>
          </div>
        </div>
        <Link
          href="/horaires-ferry"
          className="shrink-0 text-xs font-semibold text-ocean-700 hover:text-ocean-900 hover:underline"
        >
          Tous les horaires →
        </Link>
      </div>

      {live?.isNextDay && (
        <p className="mb-3 rounded-xl bg-ocean-50 px-3 py-2 text-xs text-ocean-700">
          Plus de départ aujourd&apos;hui. Prochains : demain ({live.dayKey}).
        </p>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <FerryDirection
          label={directionTitle("Moorea to Tahiti")}
          departures={moorea}
          loading={loading}
        />
        <FerryDirection
          label={directionTitle("Tahiti to Moorea")}
          departures={tahiti}
          loading={loading}
        />
      </div>

      <FerrySourceNote className="mt-4" />
    </div>
  );
}

function FerryDirection({
  label,
  departures,
  loading,
}: {
  label: string;
  departures: TimedCrossing[];
  loading: boolean;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-ocean-100 bg-gradient-to-br from-ocean-50 to-lagon-50 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ocean-700">
        {label}
      </p>
      {loading ? (
        <ul className="space-y-2" aria-hidden>
          <li className="h-11 animate-pulse rounded-lg bg-white/70" />
          <li className="h-11 animate-pulse rounded-lg bg-white/70" />
          <li className="h-11 animate-pulse rounded-lg bg-white/70" />
        </ul>
      ) : departures.length === 0 ? (
        <p className="text-sm text-ocean-600">Plus de départ aujourd&apos;hui.</p>
      ) : (
        <ul className="space-y-2">
          {departures.map((departure) => (
            <li key={`${departure.time}-${departure.company}`}>
              <DepartureRow departure={departure} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DepartureRow({ departure }: { departure: TimedCrossing }) {
  return (
    <div className="grid grid-cols-[4.25rem_minmax(0,1fr)_1.75rem] items-center gap-x-2 rounded-lg bg-white/80 px-2 py-1.5">
      <span
        className={`font-bold tabular-nums text-ocean-950${
          departure.disruption === "cancelled" ? " line-through" : ""
        }`}
      >
        {departure.time}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-ocean-800" title={departure.company}>
          {departure.companyLabel}
        </span>
        <span className="block text-[11px] text-ocean-600">
          {departure.disruption === "cancelled"
            ? "Annulé"
            : formatMinutesUntil(departure.minutesUntil)}
          {departure.disruption && departure.disruption !== "cancelled" ? (
            <FerryDisruptionBadge disruption={departure.disruption} />
          ) : null}
        </span>
      </span>
      <a
        href={ferryBookingUrl(departure.company)}
        target="_blank"
        rel="noopener noreferrer"
        className="justify-self-end rounded-md p-1 text-ocean-600 hover:bg-ocean-100"
        aria-label={`Billetterie ${departure.companyLabel}`}
        title={`Billetterie ${departure.companyLabel}`}
      >
        <Ticket size={14} aria-hidden />
      </a>
    </div>
  );
}
