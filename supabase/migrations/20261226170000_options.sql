-- Stock option grants, their vesting terms, and each person's view of their own grants.
--
--   option_grants        options promised to one holder from one pool
--   vesting_adjustments  accelerations and pauses of a grant
--   share_entries.grant_id  an issue with a grant is an exercise; voiding it undoes the exercise
--   my_equity()          the signed-in user's own signed grants, matched by email
--
-- What has vested is never stored: the app works it out from the terms (src/lib/vesting.ts). The
-- database guards the hard limits: the pool's size, the grant's size and the dates.
--
-- A grant's state follows from its dates:
--   signed_on null   draft: holds options in the pool, but the person can't see or exercise it
--   signed_on        granted
--   ended_on         vesting stopped (the person left, or it was cancelled). ended_vested is what they
--                    keep and may exercise up to exercise_until; the rest is back in the pool.
--
-- Run after 20261225180000_safes.sql.

-- Months from signing during which exercising may cost extra tax, depending on the country. 0 = no such rule.
alter table public.option_pools add column holding_months int not null default 0 check (holding_months between 0 and 120);

create table public.option_grants (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references public.organizations (id) on delete cascade,
  pool_id               uuid not null,
  stakeholder_id        uuid not null,
  class_id              uuid not null,
  options               bigint not null check (options between 1 and 1000000000000),
  exercise_price        numeric(18, 6) not null check (exercise_price >= 0),
  signed_on             date check (signed_on between date '1990-01-01' and date '2100-12-31'),
  vesting_start         date not null check (vesting_start between date '1990-01-01' and date '2100-12-31'),
  vesting_months        int not null default 48 check (vesting_months between 1 and 120),
  cliff_months          int not null default 12,
  interval_months       int not null default 1 check (interval_months in (1, 3, 12)),
  -- Days to exercise after leaving, from the agreement.
  exercise_window_days  int not null default 90 check (exercise_window_days between 0 and 3650),
  -- Last day to exercise, whatever happens. Null = none.
  expires_on            date check (expires_on <= date '2100-12-31'),
  ended_on              date,
  ended_vested          bigint,
  exercise_until        date check (exercise_until <= date '2100-12-31'),
  note                  text not null default '' check (length(note) <= 1000),
  created_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, pool_id) references public.option_pools (org_id, id),
  foreign key (org_id, stakeholder_id) references public.stakeholders (org_id, id),
  foreign key (org_id, class_id) references public.share_classes (org_id, id),
  constraint grants_cliff check (cliff_months between 0 and vesting_months),
  constraint grants_expiry check (expires_on is null or signed_on is null or expires_on > signed_on),
  constraint grants_end check (
    (ended_on is null and ended_vested is null and exercise_until is null)
    or (signed_on is not null and ended_on is not null and ended_vested is not null and exercise_until is not null
        and ended_on >= signed_on and exercise_until >= ended_on and ended_vested between 0 and options))
);
create index option_grants_pool_idx on public.option_grants (org_id, pool_id);
create index option_grants_stakeholder_idx on public.option_grants (org_id, stakeholder_id);
create index option_grants_class_idx on public.option_grants (org_id, class_id);

-- accelerate: that many extra options vest that day. pause: the days from occurred_on up to and
-- including until_on don't count, so later vesting dates move back by that long.
create table public.vesting_adjustments (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  grant_id     uuid not null,
  kind         text not null check (kind in ('accelerate', 'pause')),
  occurred_on  date not null check (occurred_on between date '1990-01-01' and date '2100-12-31'),
  until_on     date check (until_on <= date '2100-12-31'),
  options      bigint check (options between 1 and 1000000000000),
  created_at   timestamptz not null default now(),
  foreign key (org_id, grant_id) references public.option_grants (org_id, id) on delete cascade,
  check (case kind when 'accelerate' then options is not null and until_on is null
                   else options is null and until_on is not null and until_on >= occurred_on end)
);
create index vesting_adjustments_grant_idx on public.vesting_adjustments (org_id, grant_id);

alter table public.share_entries
  add column grant_id uuid,
  add constraint share_entries_grant_fk foreign key (org_id, grant_id) references public.option_grants (org_id, id),
  add constraint share_entries_grant_issue check (grant_id is null or kind = 'issue');
create index share_entries_grant_idx on public.share_entries (org_id, grant_id) where grant_id is not null;
create index stakeholders_email_idx on public.stakeholders (email) where email <> '';

-------------------------------------------------------------------------------
-- Rules
-------------------------------------------------------------------------------
create trigger option_grants_touch before update on public.option_grants for each row execute function public.touch_updated_at();
create trigger option_grants_lock_org before update of org_id on public.option_grants for each row execute function public.equity_lock_org();
create trigger vesting_adjustments_lock_org before update of org_id on public.vesting_adjustments for each row execute function public.equity_lock_org();

-- Raises when a pool's grants need more options than it has. A live grant or draft needs all its
-- options, an ended one what the person keeps, and a lapsed one only what was exercised.
create function public.equity_check_pool(p_pool uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_reserved bigint;
  v_used numeric;
begin
  select p.reserved into v_reserved from public.option_pools p where p.id = p_pool;
  select coalesce(sum(case
           when g.expires_on < current_date or g.exercise_until < current_date then g.exercised
           when g.ended_on is not null then greatest(g.ended_vested, g.exercised)
           else g.options end), 0)
    into v_used
  from (
    select o.*, coalesce((select sum(e.shares) from public.share_entries e
                          where e.org_id = o.org_id and e.grant_id = o.id and e.voided_at is null), 0) as exercised
    from public.option_grants o where o.pool_id = p_pool
  ) g;
  if v_used > v_reserved then
    raise exception 'The pool has % options, and its grants would need %.', v_reserved, v_used using errcode = 'P0001';
  end if;
end $$;
revoke all on function public.equity_check_pool(uuid) from public, anon, authenticated;

create function public.option_grants_check()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_exercised numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('venture.share_entries:' || new.org_id::text, 0));
  if tg_op = 'UPDATE' then
    select coalesce(sum(e.shares), 0) into v_exercised from public.share_entries e
    where e.org_id = new.org_id and e.grant_id = new.id and e.voided_at is null;
    if v_exercised > 0 then
      if new.signed_on is null or new.stakeholder_id <> old.stakeholder_id or new.class_id <> old.class_id then
        raise exception 'Options from this grant were exercised, so its holder, share class and signing can''t change.' using errcode = 'P0001';
      end if;
      if coalesce(new.ended_vested, new.options) < v_exercised then
        raise exception '% options were already exercised.', v_exercised using errcode = 'P0001';
      end if;
    end if;
    if new.pool_id <> old.pool_id then
      perform public.equity_check_pool(old.pool_id);
    end if;
  end if;
  perform public.equity_check_pool(new.pool_id);
  return null;
end $$;
create trigger option_grants_check after insert or update on public.option_grants
  for each row execute function public.option_grants_check();

create function public.option_pools_check()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('venture.share_entries:' || new.org_id::text, 0));
  perform public.equity_check_pool(new.id);
  return null;
end $$;
create trigger option_pools_check after update of reserved on public.option_pools
  for each row execute function public.option_pools_check();

-- An exercise must match its grant: same holder and class, on an allowed day, within what was granted.
create function public.share_entries_check_exercise()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  g public.option_grants;
  v_total numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('venture.share_entries:' || new.org_id::text, 0));
  select * into g from public.option_grants o where o.id = new.grant_id and o.org_id = new.org_id;
  if g.id is null then
    return null; -- the foreign key reports it
  end if;
  if g.signed_on is null or new.occurred_on < g.signed_on then
    raise exception 'Options can''t be exercised before the grant is signed.' using errcode = 'P0001';
  end if;
  if new.to_id <> g.stakeholder_id or new.class_id <> g.class_id then
    raise exception 'The shares have to go to the grant''s holder, in its share class.' using errcode = 'P0001';
  end if;
  if new.occurred_on > least(g.exercise_until, g.expires_on) then
    raise exception 'These options could be exercised until %.', to_char(least(g.exercise_until, g.expires_on), 'YYYY-MM-DD') using errcode = 'P0001';
  end if;
  select sum(e.shares) into v_total from public.share_entries e
  where e.org_id = new.org_id and e.grant_id = new.grant_id and e.voided_at is null;
  if v_total > coalesce(g.ended_vested, g.options) then
    raise exception 'That''s more options than this grant has left.' using errcode = 'P0001';
  end if;
  perform public.equity_check_pool(g.pool_id);
  return null;
end $$;
create trigger share_entries_check_exercise after insert on public.share_entries
  for each row when (new.grant_id is not null) execute function public.share_entries_check_exercise();

-------------------------------------------------------------------------------
-- Access: owners only, plus my_equity() for each person's own signed grants
-------------------------------------------------------------------------------
revoke all on public.option_grants, public.vesting_adjustments from anon;
alter table public.option_grants       enable row level security;
alter table public.vesting_adjustments enable row level security;

create policy "option grants: owners read"   on public.option_grants for select to authenticated using (public.is_org_owner(org_id));
create policy "option grants: owners add"    on public.option_grants for insert to authenticated with check (public.is_org_owner(org_id));
create policy "option grants: owners change" on public.option_grants for update to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
-- A signed grant is ended, not deleted.
create policy "option grants: owners delete drafts" on public.option_grants for delete to authenticated
  using (public.is_org_owner(org_id) and signed_on is null);
create policy "vesting adjustments: owners only" on public.vesting_adjustments for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- People with a grant usually aren't members of the organization, because members can read its
-- pipeline. This returns only their own signed grants: no totals, other holders, notes or drafts.
create function public.my_equity()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'org_id', o.id,
    'org_name', o.name,
    'currency', o.currency,
    'class_name', c.name,
    'holding_months', p.holding_months,
    'grant', jsonb_build_object(
      'id', g.id, 'options', g.options, 'exercise_price', g.exercise_price, 'signed_on', g.signed_on,
      'vesting_start', g.vesting_start, 'vesting_months', g.vesting_months, 'cliff_months', g.cliff_months,
      'interval_months', g.interval_months, 'exercise_window_days', g.exercise_window_days, 'expires_on', g.expires_on,
      'ended_on', g.ended_on, 'ended_vested', g.ended_vested, 'exercise_until', g.exercise_until),
    'adjustments', coalesce((
      select jsonb_agg(jsonb_build_object('grant_id', a.grant_id, 'kind', a.kind, 'occurred_on', a.occurred_on,
                                          'until_on', a.until_on, 'options', a.options) order by a.occurred_on)
      from public.vesting_adjustments a where a.org_id = g.org_id and a.grant_id = g.id), '[]'),
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object('grant_id', e.grant_id, 'shares', e.shares, 'occurred_on', e.occurred_on,
                                          'voided_at', e.voided_at) order by e.occurred_on)
      from public.share_entries e where e.org_id = g.org_id and e.grant_id = g.id and e.voided_at is null), '[]')
  ) order by o.name, g.signed_on, g.id), '[]')
  from public.stakeholders s
  join public.option_grants g on g.org_id = s.org_id and g.stakeholder_id = s.id
  join public.organizations o on o.id = g.org_id
  join public.option_pools p on p.id = g.pool_id
  join public.share_classes c on c.id = g.class_id
  where s.email <> '' and s.email = public.jwt_email() and g.signed_on is not null
$$;
revoke all on function public.my_equity() from public, anon;
grant execute on function public.my_equity() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.option_grants, public.vesting_adjustments;
  end if;
end $$;
