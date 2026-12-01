-- CareerAgent private profile and immutable approval queue.
-- Run in the existing CareerTrack Supabase project after reviewing RLS.
create table if not exists public.careeragent_profile (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  profile jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.careeragent_profile enable row level security;
revoke all on public.careeragent_profile from public, anon, authenticated;
grant select on public.careeragent_profile to authenticated;
grant select,insert,update on public.careeragent_profile to service_role;
create policy careeragent_profile_owner on public.careeragent_profile for select to authenticated
  using (owner_id = (select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create table if not exists public.careeragent_packages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  source_id text not null,
  company text not null,
  title text not null,
  location text not null default '',
  job_url text not null,
  start_date text not null default 'Unknown',
  job_description text not null,
  review_text text not null,
  cv_draft text not null,
  cover_letter text not null,
  payload_hash text not null default '',
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','submitting','submitted','needs_input','failed')),
  approved_at timestamptz,
  approved_hash text,
  submitted_at timestamptz,
  submission_receipt jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, source, source_id)
);
alter table public.careeragent_packages enable row level security;
revoke all on public.careeragent_packages from public, anon, authenticated;
grant select on public.careeragent_packages to authenticated;
grant select,insert,update on public.careeragent_packages to service_role;
create policy careeragent_packages_owner on public.careeragent_packages for select to authenticated
  using (owner_id = (select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create table if not exists public.careeragent_approval_events (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid not null references public.careeragent_packages(id) on delete cascade,
  decision text not null check (decision in ('approved','rejected')),
  payload_hash text not null,
  decided_at timestamptz not null default now()
);
alter table public.careeragent_approval_events enable row level security;
revoke all on public.careeragent_approval_events from public, anon, authenticated;
grant select on public.careeragent_approval_events to authenticated;
grant select on public.careeragent_approval_events to service_role;
create policy careeragent_events_owner on public.careeragent_approval_events for select to authenticated
  using (owner_id = (select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create or replace function public.careeragent_guard_package() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.status <> 'pending_review' and
      (old.source,old.source_id,old.company,old.title,old.location,old.job_url,old.start_date,old.job_description,old.review_text,old.cv_draft,old.cover_letter)
      is distinct from
      (new.source,new.source_id,new.company,new.title,new.location,new.job_url,new.start_date,new.job_description,new.review_text,new.cv_draft,new.cover_letter) then
      raise exception 'Approved or processed package content cannot change';
    end if;
    if old.status = 'pending_review' and new.status not in ('pending_review','approved','rejected') then
      raise exception 'Package needs review before processing';
    elsif old.status = 'approved' and new.status not in ('approved','submitting','needs_input') then
      raise exception 'Invalid approved-package transition';
    elsif old.status = 'submitting' and new.status not in ('submitting','submitted','needs_input','failed') then
      raise exception 'Invalid submission transition';
    elsif old.status in ('submitted','rejected') and new.status <> old.status then
      raise exception 'Final package status cannot change';
    end if;
    if old.approved_hash is not null and
      (new.approved_hash is distinct from old.approved_hash or new.approved_at is distinct from old.approved_at) then
      raise exception 'Approval record cannot change';
    end if;
  end if;
  new.payload_hash := encode(extensions.digest(convert_to(pg_catalog.jsonb_build_object(
    'source',new.source,'source_id',new.source_id,'company',new.company,'title',new.title,
    'location',new.location,'job_url',new.job_url,'start_date',new.start_date,
    'job_description',new.job_description,'review_text',new.review_text,
    'cv_draft',new.cv_draft,'cover_letter',new.cover_letter
  )::text, 'UTF8'), 'sha256'), 'hex');
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.careeragent_guard_package() from public, anon, authenticated;
create trigger careeragent_guard before insert or update on public.careeragent_packages
  for each row execute function public.careeragent_guard_package();

create or replace function public.careeragent_decide_package(
  p_package_id uuid, p_expected_hash text, p_decision text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_package public.careeragent_packages%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Sign in required';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;
  select * into v_package from public.careeragent_packages
    where id = p_package_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Package not found'; end if;
  if v_package.status <> 'pending_review' then raise exception 'Package already decided'; end if;
  if v_package.payload_hash <> p_expected_hash then raise exception 'Package changed; review the latest version'; end if;
  update public.careeragent_packages set status = p_decision,
    approved_at = case when p_decision = 'approved' then now() else null end,
    approved_hash = case when p_decision = 'approved' then v_package.payload_hash else null end
    where id = p_package_id;
  insert into public.careeragent_approval_events(owner_id,package_id,decision,payload_hash)
    values(auth.uid(),p_package_id,p_decision,v_package.payload_hash);
end; $$;
revoke all on function public.careeragent_decide_package(uuid,text,text) from public, anon, authenticated;
grant execute on function public.careeragent_decide_package(uuid,text,text) to authenticated;

