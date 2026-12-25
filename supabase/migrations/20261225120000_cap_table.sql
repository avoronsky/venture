-- Cap table: who holds shares in the organization.
--
--   stakeholders   people and firms that hold (or will hold) equity; optionally linked to a pipeline investor
--   share_classes  Common, Preferred, ... with a nominal value per share
--   share_entries  the ledger: every issue, transfer and cancellation of shares
--
-- Holdings are never stored. They are the sum of the ledger up to a date, so the cap table can be
-- shown as of any day. A ledger entry can't be edited or deleted; a mistake is voided and stays visible.
-- No holder's balance may be negative on any date.
--
-- Owners only, like investor updates: editors and viewers get nothing back from these tables.

-------------------------------------------------------------------------------
-- Tables
-------------------------------------------------------------------------------
create table public.stakeholders (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 200),
  kind         text not null default 'investor' check (kind in ('founder', 'investor', 'employee', 'advisor', 'other')),
  email        text not null default '' check (email = '' or (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 320)),
  -- The pipeline investor this holder came from, if any. The holder stays when the investor or its round is deleted.
  investor_id  uuid references public.investors (id) on delete set null,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (org_id, id)
);
create unique index stakeholders_name_idx on public.stakeholders (org_id, lower(trim(name)));
create index stakeholders_investor_idx on public.stakeholders (investor_id) where investor_id is not null;

create table public.share_classes (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id) on delete cascade,
  name           text not null check (length(trim(name)) between 1 and 80),
  nominal_value  numeric(14, 6) not null default 0 check (nominal_value >= 0),
  created_at     timestamptz not null default now(),
  unique (org_id, id)
);
create unique index share_classes_name_idx on public.share_classes (org_id, lower(trim(name)));

-- issue: to_id receives new shares. transfer: from_id → to_id. cancel: from_id's shares cease to exist.
create table public.share_entries (
  id               bigint generated always as identity primary key,
  org_id           uuid not null references public.organizations (id) on delete cascade,
  class_id         uuid not null,
  kind             text not null check (kind in ('issue', 'transfer', 'cancel')),
  from_id          uuid,
  to_id            uuid,
  shares           bigint not null check (shares between 1 and 1000000000000),
  price_per_share  numeric(18, 6) check (price_per_share >= 0),
  occurred_on      date not null check (occurred_on between date '1990-01-01' and date '2100-12-31'),
  note             text not null default '' check (length(note) <= 1000),
  author_email     text,
  created_at       timestamptz not null default now(),
  voided_at        timestamptz,
  voided_by        text,
  -- Composite keys: a class or holder of another organization can't be used.
  foreign key (org_id, class_id) references public.share_classes (org_id, id),
  foreign key (org_id, from_id) references public.stakeholders (org_id, id),
  foreign key (org_id, to_id) references public.stakeholders (org_id, id),
  check (case kind
           when 'issue' then from_id is null and to_id is not null
           when 'transfer' then from_id is not null and to_id is not null and from_id <> to_id
           else from_id is not null and to_id is null end)
);
create index share_entries_org_idx on public.share_entries (org_id, occurred_on, id);
create index share_entries_from_idx on public.share_entries (org_id, from_id);
create index share_entries_to_idx on public.share_entries (org_id, to_id);
create index share_entries_class_idx on public.share_entries (org_id, class_id);

-------------------------------------------------------------------------------
-- Rules
-------------------------------------------------------------------------------
create trigger stakeholders_touch before update on public.stakeholders
  for each row execute function public.touch_updated_at();

create function public.equity_lock_org()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.org_id is distinct from old.org_id then
    raise exception 'Cap table records cannot be moved to another organization.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger stakeholders_lock_org before update of org_id on public.stakeholders
  for each row execute function public.equity_lock_org();
create trigger share_classes_lock_org before update of org_id on public.share_classes
  for each row execute function public.equity_lock_org();

create function public.stakeholders_check_investor()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.investor_id is not null and not exists (
       select 1 from public.investors i where i.id = new.investor_id and i.org_id = new.org_id) then
    raise exception 'That investor belongs to another organization.' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger stakeholders_check_investor before insert or update of investor_id on public.stakeholders
  for each row execute function public.stakeholders_check_investor();

-- The author is always the signed-in user. After that, the only possible change is voiding, once.
create function public.share_entries_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.author_email := nullif(public.jwt_email(), '');
    new.created_at := now();
    new.voided_at := null;
    new.voided_by := null;
    return new;
  end if;
  if old.voided_at is not null or new.voided_at is null
     or to_jsonb(new) - 'voided_at' - 'voided_by' is distinct from to_jsonb(old) - 'voided_at' - 'voided_by' then
    raise exception 'A ledger entry can''t be changed. Void it and record a new one.' using errcode = 'P0001';
  end if;
  new.voided_at := now();
  new.voided_by := nullif(public.jwt_email(), '');
  return new;
end $$;
create trigger share_entries_guard before insert or update on public.share_entries
  for each row execute function public.share_entries_guard();

-- After any change, every holder's running balance in that class must stay at zero or above on every
-- date, so a backdated transfer or a voided issue can't leave a later entry without shares behind it.
create function public.share_entries_check_balance()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_day date;
begin
  -- One ledger change per organization at a time, so two transfers can't spend the same shares.
  perform pg_advisory_xact_lock(hashtextextended('venture.share_entries:' || new.org_id::text, 0));

  select s.name, b.occurred_on into v_name, v_day
  from (
    select d.holder, d.occurred_on, sum(sum(d.delta)) over (partition by d.holder order by d.occurred_on) as balance
    from (
      select e.to_id as holder, e.occurred_on, e.shares as delta from public.share_entries e
      where e.org_id = new.org_id and e.class_id = new.class_id and e.voided_at is null and e.to_id is not null
      union all
      select e.from_id, e.occurred_on, -e.shares from public.share_entries e
      where e.org_id = new.org_id and e.class_id = new.class_id and e.voided_at is null and e.from_id is not null
    ) d
    group by d.holder, d.occurred_on
  ) b
  join public.stakeholders s on s.id = b.holder
  where b.balance < 0
  order by b.occurred_on
  limit 1;

  if v_name is not null then
    raise exception '% wouldn''t have enough shares on %.', v_name, to_char(v_day, 'YYYY-MM-DD') using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger share_entries_check_balance after insert or update on public.share_entries
  for each row execute function public.share_entries_check_balance();

-------------------------------------------------------------------------------
-- Access: owners only. The ledger has no delete policy.
-------------------------------------------------------------------------------
revoke all on public.stakeholders, public.share_classes, public.share_entries from anon;

alter table public.stakeholders  enable row level security;
alter table public.share_classes enable row level security;
alter table public.share_entries enable row level security;

create policy "stakeholders: owners only" on public.stakeholders for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
create policy "share classes: owners only" on public.share_classes for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
create policy "share entries: owners read" on public.share_entries for select to authenticated
  using (public.is_org_owner(org_id));
create policy "share entries: owners record" on public.share_entries for insert to authenticated
  with check (public.is_org_owner(org_id));
create policy "share entries: owners void" on public.share_entries for update to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.stakeholders, public.share_classes, public.share_entries;
  end if;
end $$;
