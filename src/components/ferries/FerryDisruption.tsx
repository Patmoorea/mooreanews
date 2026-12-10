import {
  ferryStatusClass,
  ferryStatusLabel,
} from "@/lib/ferry-live-status";
import type { Crossing } from "@/lib/ferry-schedule";

export function FerryDisruptionBadge({
  disruption,
}: {
  disruption?: Crossing["disruption"];
}) {
  if (!disruption) return null;
  return (
    <span
      className={`ml-1 inline-flex rounded-full px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide no-underline ${ferryStatusClass(disruption).replace("line-through", "")}`}
    >
      {ferryStatusLabel(disruption)}
    </span>
  );
}
