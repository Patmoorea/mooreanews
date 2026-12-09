import { ferryCopyStatus } from "@/lib/ferry-schedule";

export function FerrySourceNote({ className = "" }: { className?: string }) {
  const copy = ferryCopyStatus();
  return (
    <p
      className={
        copy.stale
          ? `rounded-xl border border-tiare-300 bg-tiare-50 px-3 py-2 text-xs leading-relaxed text-tiare-800 ${className}`
          : `text-[11px] leading-relaxed text-ocean-500 ${className}`
      }
    >
      {copy.label}{" "}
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
