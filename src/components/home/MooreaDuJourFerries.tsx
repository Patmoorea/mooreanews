"use client";

import Link from "next/link";
import { ArrowRight, Ship } from "lucide-react";
import { useFerryLive } from "@/components/ferries/FerryLive";
import {
  directionTitle,
  formatMinutesUntil,
  nextPerCompany,
} from "@/lib/ferry-schedule";

export function MooreaDuJourFerries() {
  const live = useFerryLive();
  const running = (rows: NonNullable<typeof live>["fromMoorea"]) =>
    nextPerCompany(rows.filter((row) => row.disruption !== "cancelled"));
  const moorea = live ? running(live.fromMoorea) : [];
  const tahiti = live ? running(live.fromTahiti) : [];

  return (
    <article className="rounded-2xl border border-white/10 bg-white/10 p-5 backdrop-blur">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-lagon-200">
        <Ship size={14} aria-hidden />
        Prochains ferries
      </div>
      {live?.isNextDay && (
        <p className="mb-2 text-xs text-ocean-200">Demain · {live.dayKey}</p>
      )}
      {!live ? (
        <p className="text-sm text-ocean-100">Calcul à l&apos;heure de Tahiti…</p>
      ) : (
        <div className="space-y-3 text-sm">
          <CompanyList label={directionTitle("Moorea to Tahiti")} rows={moorea} />
          <CompanyList label={directionTitle("Tahiti to Moorea")} rows={tahiti} />
        </div>
      )}
      <div className="mt-4">
        <Link
          href="/horaires-ferry"
          className="inline-flex items-center gap-1 text-xs font-semibold text-lagon-200 transition-colors hover:text-white"
        >
          Tous les horaires
          <ArrowRight size={12} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

function CompanyList({
  label,
  rows,
}: {
  label: string;
  rows: { company: string; companyLabel: string; time: string; minutesUntil: number }[];
}) {
  if (rows.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-ocean-300">{label}</p>
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={`${label}-${row.company}`}>
            <strong className="text-base">{row.companyLabel}</strong> {row.time}
            <span className="ml-1 text-xs text-ocean-200">
              ({formatMinutesUntil(row.minutesUntil)})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
