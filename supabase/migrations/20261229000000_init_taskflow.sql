-- TaskFlow initial schema migration
-- Safe to run on a fresh Supabase project.
-- Prerequisites: email confirmation disabled in Supabase Auth settings (per app spec).

-- Enable pgcrypto if not already enabled (provides gen_random_uuid)
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- public.users
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  created_at timestamptz not null default now(),
  constraint users_email_non_empty check (char_length(btrim(email)) >= 3 and char_length(email) <= 320),
  constraint users_full_name_length check (char_length(btrim(full_name)) >= 1 and char_length(btrim(full_name)) <= 120)
);

-- Populate public.users automatically when a new auth.users row is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  derived_name text;
begin
  derived_name := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'User'
    ),
    120
  );

  insert into public.users (id, email, full_name)
  values (new.id, coalesce(new.email, ''), derived_name)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- public.tasks
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  title text not null,
  description text,
  priority text not null default 'medium',
  status text not null default 'todo',
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_title_length check (char_length(btrim(title)) >= 1 and char_length(btrim(title)) <= 120),
  constraint tasks_description_length check (description is null or char_length(description) <= 1000),
  constraint tasks_priority_check check (priority in ('low', 'medium', 'high')),
  constraint tasks_status_check check (status in ('todo', 'in_progress', 'done'))
);

create index if not exists tasks_user_id_idx on public.tasks (user_id);

-- Auto-update updated_at on any row modification.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security & privileges
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.tasks enable row level security;

revoke all on table public.users from anon;
revoke all on table public.tasks from anon;
revoke all on table public.users from authenticated;
revoke all on table public.tasks from authenticated;

grant select on table public.users to authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;

-- users policies: users may read only their own row
drop policy if exists "users_select_own" on public.users;
create policy "users_select_own"
  on public.users
  for select
  to authenticated
  using (auth.uid() = id);

-- tasks policies: separate select, insert, update, delete restricted to auth.uid()
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own"
  on public.tasks
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own"
  on public.tasks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own"
  on public.tasks
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own"
  on public.tasks
  for delete
  to authenticated
  using (auth.uid() = user_id);
