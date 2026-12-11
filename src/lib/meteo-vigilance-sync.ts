/**
 * Synchronise la vigilance meteo.pf vers la table alerts.
 * Seule la vigilance Moorea / Îles du Vent (et le cyclone local) crée une alerte.
 * Dès que cette zone repasse au vert, toutes les alertes officielles actives sont désactivées.
 */

import {
  fetchMeteoVigilance,
  METEO_VIGILANCE_MOOREA_PAGE,
  METEO_VIGILANCE_PAGE,
  METEO_VIGILANCE_SOURCE_ID,
  vigilanceAlertTitle,
  vigilanceLocalLevel,
  vigilanceNeedsAlert,
  type MeteoVigilanceSnapshot,
} from "@/lib/meteo-vigilance";
import { notifyAlertSubscribers } from "@/lib/push-notify";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { AlertRow } from "@/lib/supabase/types";

export type MeteoVigilanceSyncResult = {
  synced: boolean;
  action: "created" | "updated" | "cleared" | "unchanged" | "skipped" | "error";
  title?: string;
  mooreaLevel?: number;
  error?: string;
};

const SYNC_TAG_PREFIX = "<!--vigilance-sync:";

const OFFICIAL_SOURCE_URLS = new Set<string>([
  METEO_VIGILANCE_MOOREA_PAGE,
  METEO_VIGILANCE_PAGE,
  METEO_VIGILANCE_SOURCE_ID,
]);

export type VigilanceAlertRef = {
  id: string;
  active: boolean;
  type: string;
  title: string;
  details: string | null;
  source_url: string | null;
  urgent: boolean;
};

export type MeteoVigilanceSyncPlan =
  | { action: "unchanged" }
  | { action: "clear"; ids: string[] }
  | { action: "create"; title: string }
  | {
      action: "update";
      id: string;
      title: string;
      deactivateIds: string[];
      notify: boolean;
    };

function detailsWithSyncTag(details: string, fingerprint: string): string {
  return `${details}\n${SYNC_TAG_PREFIX}${fingerprint}-->`;
}

function extractSyncFingerprint(details: string | null): string | null {
  if (!details) return null;
  const m = details.match(/<!--vigilance-sync:([^>]+)-->/);
  return m?.[1] ?? null;
}

function isOfficialVigilanceUrl(url: string): boolean {
  if (OFFICIAL_SOURCE_URLS.has(url)) return true;
  return (
    url.startsWith("https://meteo.pf/fr/vigilance") ||
    url.startsWith("https://www.meteo.pf/fr/vigilance")
  );
}

/** Alerte créée par cette synchro (pas une alerte météo issue d'un article). */
export function isOfficialMeteoVigilanceAlert(alert: {
  type?: string | null;
  title?: string | null;
  details?: string | null;
  source_url?: string | null;
}): boolean {
  if (alert.type !== "meteo") return false;
  const url = alert.source_url ?? "";
  const details = alert.details ?? "";
  if (details.includes(SYNC_TAG_PREFIX)) return true;
  if (isOfficialVigilanceUrl(url)) return true;
  if (details.includes("Bulletin Météo-France Polynésie")) return true;
  return false;
}

/**
 * Décide la synchro sans toucher à la base.
 * Vert local → désactiver toutes les alertes officielles actives, sans en créer.
 */
export function planMeteoVigilanceSync(
  snapshot: MeteoVigilanceSnapshot,
  alerts: VigilanceAlertRef[],
): MeteoVigilanceSyncPlan {
  const official = alerts.filter((a) => isOfficialMeteoVigilanceAlert(a));

  if (!vigilanceNeedsAlert(snapshot)) {
    const ids = official.filter((a) => a.active).map((a) => a.id);
    if (ids.length === 0) return { action: "unchanged" };
    return { action: "clear", ids };
  }

  const title = vigilanceAlertTitle(snapshot);
  const activeOfficial = official.filter((a) => a.active);
  const primary = activeOfficial[0] ?? official[0];
  if (!primary) return { action: "create", title };

  const prevFp = extractSyncFingerprint(primary.details);
  const sameState =
    primary.active &&
    primary.title === title &&
    primary.urgent === snapshot.urgent &&
    prevFp === snapshot.syncFingerprint;
  const deactivateIds = activeOfficial
    .filter((a) => a.id !== primary.id)
    .map((a) => a.id);

  if (sameState && deactivateIds.length === 0) return { action: "unchanged" };

  const previousLevel = prevFp?.split("|")[1] ?? "0";
  const levelIncreased = previousLevel < String(vigilanceLocalLevel(snapshot));

  return {
    action: "update",
    id: primary.id,
    title,
    deactivateIds,
    notify: !primary.active || levelIncreased,
  };
}

async function listMeteoAlertCandidates(): Promise<AlertRow[]> {
  const admin = getAdminSupabase();
  if (!admin) return [];

  const [activeRes, officialRes] = await Promise.all([
    admin
      .from("alerts")
      .select("*")
      .eq("type", "meteo")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("alerts")
      .select("*")
      .eq("type", "meteo")
      .in("source_url", [...OFFICIAL_SOURCE_URLS])
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const byId = new Map<string, AlertRow>();
  for (const row of [...(activeRes.data ?? []), ...(officialRes.data ?? [])]) {
    byId.set(row.id, row);
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
}

const MIN_SYNC_INTERVAL_MS = 15 * 60 * 1000;
let lastSyncAt = 0;

/** Sync throttlé — pages publiques sans bloquer ~30s sur meteo.pf. */
export async function syncMeteoVigilanceAlertIfStale(): Promise<
  MeteoVigilanceSyncResult & { skipped?: boolean }
> {
  if (Date.now() - lastSyncAt < MIN_SYNC_INTERVAL_MS) {
    return { synced: false, skipped: true, action: "skipped" };
  }
  const result = await syncMeteoVigilanceAlert();
  if (result.action !== "error") {
    lastSyncAt = Date.now();
  }
  return result;
}

/** Met à jour ou désactive l'alerte vigilance officielle. */
export async function syncMeteoVigilanceAlert(): Promise<MeteoVigilanceSyncResult> {
  const admin = getAdminSupabase();
  if (!admin) {
    return { synced: false, action: "skipped", error: "Supabase absent" };
  }

  let snapshot: MeteoVigilanceSnapshot;
  try {
    snapshot = await fetchMeteoVigilance();
  } catch (e) {
    return {
      synced: false,
      action: "error",
      error: e instanceof Error ? e.message : String(e),
    };
  }

  const existing = await listMeteoAlertCandidates();
  const plan = planMeteoVigilanceSync(snapshot, existing);
  const now = new Date().toISOString();
  const mooreaLevel = vigilanceLocalLevel(snapshot);

  switch (plan.action) {
    case "unchanged":
      return { synced: true, action: "unchanged", mooreaLevel };
    case "clear": {
      const { error } = await admin
        .from("alerts")
        .update({ active: false, updated_at: now })
        .in("id", plan.ids);
      if (error) return { synced: false, action: "error", error: error.message };
      return { synced: true, action: "cleared", mooreaLevel };
    }
    case "create": {
      const endsAt = new Date(snapshot.endValidityTime * 1000).toISOString();
      const details = detailsWithSyncTag(snapshot.details, snapshot.syncFingerprint);
      const { data: inserted, error } = await admin
        .from("alerts")
        .insert({
          type: "meteo",
          severity: snapshot.severity,
          title: plan.title,
          details,
          source_url: METEO_VIGILANCE_MOOREA_PAGE,
          starts_at: now,
          ends_at: endsAt,
          active: true,
          urgent: snapshot.urgent,
        })
        .select("*")
        .single();
      if (error) return { synced: false, action: "error", error: error.message };
      try {
        if (inserted) await notifyAlertSubscribers(inserted);
      } catch {
        /* non bloquant */
      }
      return {
        synced: true,
        action: "created",
        title: plan.title,
        mooreaLevel,
      };
    }
    case "update": {
      const endsAt = new Date(snapshot.endValidityTime * 1000).toISOString();
      const details = detailsWithSyncTag(snapshot.details, snapshot.syncFingerprint);
      const { data: updated, error } = await admin
        .from("alerts")
        .update({
          severity: snapshot.severity,
          title: plan.title,
          details,
          source_url: METEO_VIGILANCE_MOOREA_PAGE,
          starts_at: now,
          ends_at: endsAt,
          active: true,
          urgent: snapshot.urgent,
          updated_at: now,
        })
        .eq("id", plan.id)
        .select("*")
        .single();
      if (error) return { synced: false, action: "error", error: error.message };

      if (plan.deactivateIds.length > 0) {
        const { error: clearError } = await admin
          .from("alerts")
          .update({ active: false, updated_at: now })
          .in("id", plan.deactivateIds);
        if (clearError) {
          return { synced: false, action: "error", error: clearError.message };
        }
      }

      if (plan.notify) {
        try {
          if (updated) await notifyAlertSubscribers(updated);
        } catch {
          /* non bloquant */
        }
      }

      return {
        synced: true,
        action: "updated",
        title: plan.title,
        mooreaLevel,
      };
    }
    default: {
      const exhaustive: never = plan;
      return {
        synced: false,
        action: "error",
        error: `Plan de synchro inattendu: ${JSON.stringify(exhaustive)}`,
      };
    }
  }
}
