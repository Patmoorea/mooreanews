-- Insertion publique resserrée sur public.page_views.
-- À coller dans Supabase → SQL Editor si ce fichier n'est pas appliqué automatiquement.
-- Idempotent : remplaçable sans erreur.
--
-- page-analytics.sql crée page_views_public_insert en INSERT seul (WITH CHECK true),
-- sans SELECT / UPDATE / DELETE pour anon. La lecture reste page_views_admin_read
-- (is_admin()). Ce script remplace l'INSERT : anon et authenticated seulement, avec
-- contrôle de longueur et de type texte. prod-setup-all.sql porte la même policy.
-- Le service_role (dashboard, getVisitStats) contourne le RLS.
-- Le navigateur n'envoie pas viewed_at : la colonne prend default now().
--
-- Prérequis : la colonne device_type (supabase/page-analytics-v2.sql).

alter table public.page_views enable row level security;

drop policy if exists "page_views_public_insert" on public.page_views;

create policy "page_views_public_insert"
  on public.page_views
  for insert
  to anon, authenticated
  with check (
    char_length(path) < 300
    and char_length(path) > 0
    and jsonb_typeof(to_jsonb(path)) = 'string'
    and (
      referrer is null
      or (
        jsonb_typeof(to_jsonb(referrer)) = 'string'
        and char_length(referrer) <= 500
      )
    )
    and (
      visitor_id is null
      or (
        jsonb_typeof(to_jsonb(visitor_id)) = 'string'
        and char_length(visitor_id) <= 64
      )
    )
    and (
      device_type is null
      or (
        jsonb_typeof(to_jsonb(device_type)) = 'string'
        and device_type in ('mobile', 'desktop', 'tablet', 'unknown')
      )
    )
  );

-- anon : aucun SELECT, UPDATE ni DELETE.
-- On retire d'éventuelles policies larges sans toucher à la lecture admin.
drop policy if exists "page_views_public_select" on public.page_views;
drop policy if exists "page_views_public_update" on public.page_views;
drop policy if exists "page_views_public_delete" on public.page_views;
drop policy if exists "page_views_anon_select" on public.page_views;
drop policy if exists "page_views_anon_update" on public.page_views;
drop policy if exists "page_views_anon_delete" on public.page_views;

revoke select, update, delete on table public.page_views from anon;

-- Le visiteur connecté passe par le rôle authenticated (session navigateur).
grant insert on table public.page_views to anon, authenticated;
