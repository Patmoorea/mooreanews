"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import {
  buildPageViewInsert,
  claimSessionPath,
  isObviousBotUserAgent,
  readVisitorId,
} from "@/lib/page-view-track";
import { getBrowserSupabase } from "@/lib/supabase/client";

/**
 * Enregistre une page vue directement dans public.page_views (clé anon).
 * Pas de route API, pas d'action serveur : aucun temps CPU Vercel.
 * /admin est ignoré, ainsi que les bots et un même chemin déjà vu dans la session.
 * L'UTM est lu sur l'URL courante (même parseur que l'ancienne sonde), sans
 * useSearchParams : ce hook suspend le composant et bloquerait l'effet.
 */
export function PageViewTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    try {
      if (!pathname || pathname.startsWith("/admin")) return;
      const ua = navigator.userAgent ?? "";
      if (isObviousBotUserAgent(ua) || navigator.webdriver) return;

      const row = buildPageViewInsert({
        pathname,
        search: window.location.search.startsWith("?")
          ? window.location.search.slice(1)
          : window.location.search,
        referrer: document.referrer ?? "",
        visitorId: readVisitorId(localStorage),
        userAgent: ua,
      });
      if (!row) return;

      const supabase = getBrowserSupabase();
      if (!supabase) return;
      if (last.current === row.path) return;
      if (!claimSessionPath(sessionStorage, row.path)) return;
      last.current = row.path;

      void supabase
        .from("page_views")
        .insert({
          path: row.path,
          referrer: row.referrer,
          visitor_id: row.visitor_id,
          device_type: row.device_type,
        })
        .then(
          () => undefined,
          () => undefined,
        );
    } catch {
      // Un stockage bloqué ou un insert refusé ne doit jamais casser la page.
    }
  }, [pathname]);

  return null;
}
