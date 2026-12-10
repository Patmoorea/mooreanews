"use client";

import { useEffect, useState } from "react";
import { ferrySourceNote, type FerrySourceNoteModel } from "@/lib/aremiti-schedule";

export function FerrySourceNote({ className = "" }: { className?: string }) {
  const [note, setNote] = useState<FerrySourceNoteModel>(() => ferrySourceNote());
  useEffect(() => {
    setNote(ferrySourceNote(new Date()));
  }, []);

  return (
    <p
      className={
        note.stale
          ? `rounded-xl border border-tiare-300 bg-tiare-50 px-3 py-2 text-xs leading-relaxed text-tiare-800 ${className}`
          : `text-[11px] leading-relaxed text-ocean-500 ${className}`
      }
    >
      {note.label}{" "}
      <a
        href="https://www.horaires-tahiti.com"
        className="underline decoration-ocean-200 underline-offset-2"
        target="_blank"
        rel="noopener noreferrer"
      >
        horaires-tahiti.com
      </a>
    </p>
  );
}
