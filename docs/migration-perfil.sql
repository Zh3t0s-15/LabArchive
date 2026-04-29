-- =========================================================
-- LabArchive — Migración: Perfil de usuario
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- =========================================================

-- 1. Agregar columnas nuevas a public.profiles
--    (add column if not exists es seguro: no falla si ya existen)
alter table public.profiles
  add column if not exists bio          text,
  add column if not exists area_estudio text,
  add column if not exists intereses    text,
  add column if not exists especialidad text,
  add column if not exists cursos       text;

-- 2. Política RLS: cada usuario autenticado puede actualizar solo su propio perfil
--    (el rol no está en el payload permitido — solo el frontend no lo envía,
--     pero esta política no impide cambiar role si se envía directo.
--     La siguiente restricción protege eso a nivel de DB)
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using  ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

-- 3. Función que impide cambiar el role desde el cliente
--    Reemplaza el trigger set_updated_at para que también proteja el role.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- El role solo puede cambiarse desde un contexto service_role (SQL directo)
  -- Si el llamador es el usuario mismo (auth.uid() = new.id), forzamos
  -- que el role sea el mismo que tenía antes.
  if auth.uid() = new.id then
    new.role = old.role;
  end if;
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before update on public.profiles
  for each row execute procedure public.protect_profile_role();
