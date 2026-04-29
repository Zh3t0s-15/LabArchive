create extension if not exists pgcrypto;

create schema if not exists private;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('teacher', 'student')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

create table if not exists public.laboratorios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  autor text not null,
  categoria text not null,
  descripcion text not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text,
  file_size bigint,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists laboratorios_created_at_idx on public.laboratorios (created_at desc);
create index if not exists laboratorios_categoria_idx on public.laboratorios (categoria);
create index if not exists laboratorios_nombre_idx on public.laboratorios (nombre);

alter table public.laboratorios enable row level security;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    'student'
  );

  return new;
end;
$$;

create or replace function public.set_laboratorio_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is null then
    new.created_by = auth.uid();
  end if;

  return new;
end;
$$;

create or replace function private.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'teacher'
  );
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_teacher() to authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_laboratorios_updated_at on public.laboratorios;
create trigger set_laboratorios_updated_at
  before update on public.laboratorios
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_laboratorios_owner on public.laboratorios;
create trigger set_laboratorios_owner
  before insert on public.laboratorios
  for each row execute procedure public.set_laboratorio_owner();

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "laboratorios_select_authenticated" on public.laboratorios;
create policy "laboratorios_select_authenticated"
on public.laboratorios
for select
to authenticated
using (true);

drop policy if exists "laboratorios_insert_teacher" on public.laboratorios;
create policy "laboratorios_insert_teacher"
on public.laboratorios
for insert
to authenticated
with check ((select private.is_teacher()));

drop policy if exists "laboratorios_update_teacher" on public.laboratorios;
create policy "laboratorios_update_teacher"
on public.laboratorios
for update
to authenticated
using ((select private.is_teacher()))
with check ((select private.is_teacher()));

drop policy if exists "laboratorios_delete_teacher" on public.laboratorios;
create policy "laboratorios_delete_teacher"
on public.laboratorios
for delete
to authenticated
using ((select private.is_teacher()));

drop policy if exists "storage_select_authenticated_lab_files" on storage.objects;
create policy "storage_select_authenticated_lab_files"
on storage.objects
for select
to authenticated
using (bucket_id = 'lab-files');

drop policy if exists "storage_insert_teacher_lab_files" on storage.objects;
create policy "storage_insert_teacher_lab_files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'lab-files'
  and (select private.is_teacher())
);

drop policy if exists "storage_update_teacher_lab_files" on storage.objects;
create policy "storage_update_teacher_lab_files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'lab-files'
  and (select private.is_teacher())
)
with check (
  bucket_id = 'lab-files'
  and (select private.is_teacher())
);

drop policy if exists "storage_delete_teacher_lab_files" on storage.objects;
create policy "storage_delete_teacher_lab_files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'lab-files'
  and (select private.is_teacher())
);

-- Despues de crear usuarios desde Authentication > Users, promueve al docente con:
-- update public.profiles
-- set role = 'teacher'
-- where id = (select id from auth.users where email = 'profesor@tu-dominio.com');
