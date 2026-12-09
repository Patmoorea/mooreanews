"use client";

import { Ship } from "lucide-react";
import {
  directionTitle,
  formatMinutesUntil,
  type TimedCrossing,
} from "@/lib/ferry-schedule";
import { useFerryLive } from "@/components/ferries/FerryLive";

export function FerryNextBanner() {
  const live = useFerryLive();
  if (!live) {
    return (
      <p className="rounded-3xl border border-ocean-100 bg-white px-5 py-4 text-sm text-ocean-600">
        Calcul des prochains départs à l&apos;heure de Tahiti…
      </p>
    );
  }

  const moorea = live.fromMoorea[0];
  const tahiti = live.fromTahiti[0];

  return (
    <div className="rounded-3xl border border-lagon-200 bg-gradient-to-br from-ocean-800 to-lagon-800 p-5 text-white sm:p-6">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-lagon-100">
        <Ship size={16} aria-hidden />
        {live.isNextDay ? `Demain · ${live.dayKey}` : `Aujourd'hui · ${live.calendarDay}`}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <NextLine label={directionTitle("Moorea to Tahiti")} departure={moorea} />
        <NextLine label={directionTitle("Tahiti to Moorea")} departure={tahiti} />
      </div>
    </div>
  );
}

function NextLine({
  label,
  departure,
}: {
  label: string;
  departure?: TimedCrossing;
}) {
  if (!departure) {
    return (
      <p className="rounded-2xl bg-white/10 px-4 py-3 text-sm text-ocean-100">
        {label} — plus de départ.
      </p>
    );
  }
  return (
    <p className="rounded-2xl bg-white/10 px-4 py-3">
      <span className="block text-xs text-lagon-100">{label}</span>
      <span className="mt-1 block font-display text-2xl text-white">
        {departure.time}{" "}
        <span className="text-lg font-sans font-semibold">{departure.companyLabel}</span>
      </span>
      <span className="mt-1 block text-sm text-ocean-100">
        {formatMinutesUntil(departure.minutesUntil)}
      </span>
    </p>
  );
}
