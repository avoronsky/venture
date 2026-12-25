-- SAFEs and the option pool.
--
--   safes         one agreement per row, each with its own currency, cap and discount
--   option_pools  shares reserved for options; needed to work out what a SAFE converts into
--
-- A SAFE isn't shares: it never appears in share_entries until it converts and the new shares are
-- recorded there. Its state follows from its dates:
--   signed_on null       draft, not counted anywhere
--   signed_on            outstanding from that day
--   ended_on, ended_as   converted or cancelled from that day
--
-- Owners only, like the rest of the cap table. Run after 20261225120000_cap_table.sql.

create table public.safes (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations (id) on delete cascade,
  stakeholder_id  uuid not null,
  amount          numeric(14, 2) not null check (amount > 0),
  currency        text not null check (currency ~ '^[A-Z]{3}$'),
  -- post: the cap includes the shares all SAFEs convert into. pre: it doesn't.
  cap_type        text not null default 'post' check (cap_type in ('post', 'pre')),
  -- In the SAFE's own currency. Null = uncapped.
  cap             numeric(16, 2) check (cap > 0),
  discount        numeric(5, 2) not null default 0 check (discount >= 0 and discount < 100),
  mfn             boolean not null default false,
  pro_rata        boolean not null default false,
  signed_on       date check (signed_on between date '1990-01-01' and date '2100-12-31'),
  ended_on        date check (ended_on <= date '2100-12-31'),
  ended_as        text check (ended_as in ('converted', 'cancelled')),
  note            text not null default '' check (length(note) <= 1000),
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (org_id, stakeholder_id) references public.stakeholders (org_id, id),
  constraint safes_amount_below_cap check (cap is null or amount < cap),
  constraint safes_end check ((ended_on is null) = (ended_as is null)
                              and (ended_on is null or (signed_on is not null and ended_on >= signed_on)))
);
create index safes_org_idx on public.safes (org_id, signed_on);
create index safes_stakeholder_idx on public.safes (org_id, stakeholder_id);

create table public.option_pools (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 80),
  reserved     bigint not null check (reserved between 1 and 1000000000000),
  approved_on  date not null check (approved_on between date '1990-01-01' and date '2100-12-31'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (org_id, id)
);
create unique index option_pools_name_idx on public.option_pools (org_id, lower(trim(name)));

create trigger safes_touch before update on public.safes for each row execute function public.touch_updated_at();
create trigger safes_lock_org before update of org_id on public.safes for each row execute function public.equity_lock_org();
create trigger option_pools_touch before update on public.option_pools for each row execute function public.touch_updated_at();
create trigger option_pools_lock_org before update of org_id on public.option_pools for each row execute function public.equity_lock_org();

revoke all on public.safes, public.option_pools from anon;
alter table public.safes        enable row level security;
alter table public.option_pools enable row level security;

create policy "safes: owners read"   on public.safes for select to authenticated using (public.is_org_owner(org_id));
create policy "safes: owners add"    on public.safes for insert to authenticated with check (public.is_org_owner(org_id));
create policy "safes: owners change" on public.safes for update to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
-- A signed SAFE is cancelled, not deleted.
create policy "safes: owners delete drafts" on public.safes for delete to authenticated
  using (public.is_org_owner(org_id) and signed_on is null);
create policy "option pools: owners only" on public.option_pools for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.safes, public.option_pools;
  end if;
end $$;
