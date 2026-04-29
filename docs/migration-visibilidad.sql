-- =========================================================
-- LabArchive — Migración: Visibilidad y publicación programada
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- =========================================================

-- 1. Columnas nuevas en public.laboratorios
alter table public.laboratorios
  add column if not exists is_visible boolean not null default true,
  add column if not exists publish_at  timestamptz;

-- 2. Índice para filtrado eficiente por visibilidad
create index if not exists laboratorios_visibility_idx
  on public.laboratorios (is_visible, publish_at);

-- 3. Reemplazar política SELECT:
--    Student: solo laboratorios visibles cuyo publish_at ya pasó (o es null)
--    Teacher: ve todos (publicados, ocultos y programados)
drop policy if exists "laboratorios_select_authenticated" on public.laboratorios;

create policy "laboratorios_select_by_role"
on public.laboratorios
for select
to authenticated
using (
  private.is_teacher()
  OR (
    is_visible = true
    AND (publish_at IS NULL OR publish_at <= now())
  )
);
