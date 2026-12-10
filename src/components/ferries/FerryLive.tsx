"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { displayedUpcoming } from "@/lib/aremiti-schedule";
import {
  formatMinutesUntil,
  type DayKey,
  type Direction,
  type UpcomingFerries,
} from "@/lib/ferry-schedule";

const FerryLiveContext = createContext<UpcomingFerries | null>(null);

/** Une seule horloge Tahiti pour les widgets ferry de la page. */
export function FerryLiveProvider({ children }: { children: React.ReactNode }) {
  const [live, setLive] = useState<UpcomingFerries | null>(null);

  useEffect(() => {
    const update = () => setLive(displayedUpcoming(new Date()));
    update();
    const id = window.setInterval(update, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return <FerryLiveContext.Provider value={live}>{children}</FerryLiveContext.Provider>;
}

export function useFerryLive(): UpcomingFerries | null {
  return useContext(FerryLiveContext);
}

export function FerryDayBadge({ dayKey }: { dayKey: DayKey }) {
  const live = useFerryLive();
  if (!live) return null;
  if (!live.isNextDay && live.calendarDay === dayKey) {
    return (
      <span className="inline-flex items-center rounded-full bg-ocean-800 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        Aujourd&apos;hui
      </span>
    );
  }
  if (live.isNextDay && live.dayKey === dayKey) {
    return (
      <span className="inline-flex items-center rounded-full bg-lagon-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        Demain
      </span>
    );
  }
  return null;
}

export function FerryNextHint({
  dayKey,
  direction,
  time,
  company,
}: {
  dayKey: DayKey;
  direction: Direction;
  time: string;
  company: string;
}) {
  const live = useFerryLive();
  if (!live || live.dayKey !== dayKey) return null;
  const list = direction === "Moorea to Tahiti" ? live.fromMoorea : live.fromTahiti;
  const next = list.find((row) => row.disruption !== "cancelled");
  if (!next || next.time !== time || next.company !== company) return null;
  return (
    <span className="mt-1 flex w-fit items-center rounded-full bg-lagon-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-lagon-800">
      Prochain · {formatMinutesUntil(next.minutesUntil)}
    </span>
  );
}
