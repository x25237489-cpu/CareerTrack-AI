-- Run once in a new Supabase project. Disable public signups in Auth settings.
create table public.applications (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 company text not null check (length(trim(company)) between 1 and 200),
 role text not null check (length(trim(role)) between 1 and 300),
 sector text not null default '',
 status text not null default 'Applied' check (status in ('Saved','Applied','Acknowledged','Assessment','Interview','Final interview','Offer','Rejected','Withdrawn')),
 applied_on date, deadline date, next_action text not null default '',
 location text not null default '', sponsorship text not null default 'Unknown',
 notes text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(owner_id, id)
);
create unique index applications_identity on public.applications(owner_id, lower(trim(company)), lower(trim(role)));
alter table public.applications enable row level security;
create policy own_applications on public.applications for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.applications from anon;
grant select,insert,update,delete on public.applications to authenticated;
create table public.application_history (
 id bigint generated always as identity primary key,
 owner_id uuid not null, application_id uuid not null,
 event text not null, before_data jsonb, after_data jsonb,
 recorded_at timestamptz not null default now()
);
alter table public.application_history enable row level security;
create policy own_history on public.application_history for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.application_history from anon, authenticated;
grant select on public.application_history to authenticated;
create function public.record_application_event() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if TG_OP = 'UPDATE' then new.updated_at := now(); end if;
 if TG_OP = 'DELETE' then
 insert into public.application_history(owner_id,application_id,event,before_data) values(old.owner_id,old.id,TG_OP,to_jsonb(old)); return old;
 elsif TG_OP = 'INSERT' then
 insert into public.application_history(owner_id,application_id,event,after_data) values(new.owner_id,new.id,TG_OP,to_jsonb(new)); return new;
 else
 insert into public.application_history(owner_id,application_id,event,before_data,after_data) values(new.owner_id,new.id,TG_OP,to_jsonb(old),to_jsonb(new)); return new;
 end if;
end; $$;
revoke execute on function public.record_application_event() from public, anon, authenticated;
create trigger application_events before insert or update or delete on public.applications for each row execute function public.record_application_event();
