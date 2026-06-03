
-- ============ ENUMS ============
create type public.app_role as enum ('owner', 'admin', 'manager', 'employee');
create type public.org_plan as enum ('trial', 'essential', 'pro', 'premium');

-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

-- ============ ORGANIZATIONS ============
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  industry text,
  plan public.org_plan not null default 'trial',
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  onboarding_completed boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organizations enable row level security;

-- ============ MEMBERSHIPS ============
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'employee',
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

alter table public.organization_members enable row level security;

-- ============ SECURITY DEFINER HELPERS ============
create or replace function public.is_org_member(_org_id uuid, _user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = _org_id and user_id = _user_id
  )
$$;

create or replace function public.has_role(_org_id uuid, _user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = _org_id and user_id = _user_id and role = _role
  )
$$;

create or replace function public.has_any_role(_org_id uuid, _user_id uuid, _roles public.app_role[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = _org_id and user_id = _user_id and role = any(_roles)
  )
$$;

-- ============ RLS POLICIES ============
create policy "orgs_select_member" on public.organizations
  for select to authenticated using (public.is_org_member(id, auth.uid()));

create policy "orgs_insert_self" on public.organizations
  for insert to authenticated with check (created_by = auth.uid());

create policy "orgs_update_admin" on public.organizations
  for update to authenticated
  using (public.has_any_role(id, auth.uid(), array['owner','admin']::public.app_role[]));

create policy "orgs_delete_owner" on public.organizations
  for delete to authenticated
  using (public.has_role(id, auth.uid(), 'owner'));

create policy "members_select_same_org" on public.organization_members
  for select to authenticated
  using (public.is_org_member(organization_id, auth.uid()));

create policy "members_insert_admin_or_self_owner" on public.organization_members
  for insert to authenticated
  with check (
    public.has_any_role(organization_id, auth.uid(), array['owner','admin']::public.app_role[])
    or (
      user_id = auth.uid()
      and role = 'owner'
      and not exists (select 1 from public.organization_members where organization_id = organization_members.organization_id)
    )
  );

create policy "members_update_admin" on public.organization_members
  for update to authenticated
  using (public.has_any_role(organization_id, auth.uid(), array['owner','admin']::public.app_role[]));

create policy "members_delete_admin" on public.organization_members
  for delete to authenticated
  using (
    public.has_any_role(organization_id, auth.uid(), array['owner','admin']::public.app_role[])
    or user_id = auth.uid()
  );

-- ============ PROFILE AUTO-CREATE TRIGGER ============
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ UPDATED_AT TRIGGERS ============
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger trg_orgs_updated before update on public.organizations
  for each row execute function public.touch_updated_at();
