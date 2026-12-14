-- Client Mind: staff-only storage for client plans.
--
-- Access model
--   * Nobody can read or write anything without signing in (anon gets no grants).
--   * Signing in is not enough: the user's email must be on public.staff.
--   * Sign-ups should be OFF in Auth settings; staff accounts are created by an admin.
--   * Client data is staff-only. Present mode is shown by a signed-in staff member.
--
-- Each client is one row; `data` holds the whole client document the app edits
-- (workflows, facts, items, log, plan versions, market checks).

create schema if not exists private;

-- Who may use the app. Emails are stored lower-case.
create table public.staff (
  email      text primary key check (email = lower(email)),
  name       text not null default '',
  created_at timestamptz not null default now()
);
comment on table public.staff is 'Client Mind staff allowlist. Add a row per person; the email must match their Auth login.';

create table public.clients (
  id         text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and data ->> 'id' = id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);
comment on table public.clients is 'One Client Mind client per row. data is the client document; data.id must equal id.';
create index clients_updated_by_idx on public.clients (updated_by);

-- Is the signed-in user on the staff list? SECURITY INVOKER: it reads public.staff
-- through that table's own policy, which only shows a user their own row.
create function private.is_staff()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

-- Stamp who changed a client and when (clients can't fake either).
create function private.stamp_client()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

create trigger clients_stamp
before insert or update on public.clients
for each row execute function private.stamp_client();

-- Row Level Security
alter table public.staff   enable row level security;
alter table public.clients enable row level security;

create policy "Staff can see their own staff row"
on public.staff for select
to authenticated
using (email = lower((select auth.jwt()) ->> 'email'));

create policy "Staff can read clients"
on public.clients for select
to authenticated
using ((select private.is_staff()));

create policy "Staff can add clients"
on public.clients for insert
to authenticated
with check ((select private.is_staff()));

create policy "Staff can change clients"
on public.clients for update
to authenticated
using ((select private.is_staff()))
with check ((select private.is_staff()));

create policy "Staff can delete clients"
on public.clients for delete
to authenticated
using ((select private.is_staff()));

-- Grants: nothing for anon; only what the app needs for signed-in users.
revoke all on public.staff, public.clients from anon, authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.clients to authenticated;

revoke all on function private.is_staff() from public;
revoke all on function private.stamp_client() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_staff() to authenticated;
