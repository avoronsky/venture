-- Investor updates are for organization owners only.
--
-- Before: everyone in the organization could read lists, drafts and the sent history; editors
-- could also write lists and drafts and send.
-- After: only owners can see or do anything with recipient lists, updates and deliveries.
-- Editors and viewers get nothing back from these tables, and the send functions refuse them.
-- Run after 20261126100000_investor_updates.sql. Safe to run again.

-------------------------------------------------------------------------------
-- Row level security: owners only
-------------------------------------------------------------------------------
drop policy if exists "lists: members read"   on public.recipient_lists;
drop policy if exists "lists: editors insert" on public.recipient_lists;
drop policy if exists "lists: editors update" on public.recipient_lists;
drop policy if exists "lists: editors delete" on public.recipient_lists;
drop policy if exists "lists: owners only"    on public.recipient_lists;
create policy "lists: owners only" on public.recipient_lists for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

drop policy if exists "list members: members read"   on public.recipient_list_members;
drop policy if exists "list members: editors insert" on public.recipient_list_members;
drop policy if exists "list members: editors update" on public.recipient_list_members;
drop policy if exists "list members: editors delete" on public.recipient_list_members;
drop policy if exists "list members: owners only"    on public.recipient_list_members;
create policy "list members: owners only" on public.recipient_list_members for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

drop policy if exists "updates: members read"   on public.investor_updates;
drop policy if exists "updates: editors insert" on public.investor_updates;
drop policy if exists "updates: editors update" on public.investor_updates;
drop policy if exists "updates: editors delete drafts, owners delete any" on public.investor_updates;
drop policy if exists "updates: owners only"    on public.investor_updates;
create policy "updates: owners only" on public.investor_updates for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- Deliveries are still written only by the send functions below.
drop policy if exists "deliveries: members read" on public.update_deliveries;
drop policy if exists "deliveries: owners read"  on public.update_deliveries;
create policy "deliveries: owners read" on public.update_deliveries for select to authenticated
  using (public.is_org_owner(org_id));

-------------------------------------------------------------------------------
-- Sending: owners only (same functions, the permission check changes)
-------------------------------------------------------------------------------
create or replace function public.begin_update_send(p_update uuid, p_sender text)
returns setof public.update_deliveries
language plpgsql security definer set search_path = ''
as $$
declare
  u public.investor_updates;
  v_list public.recipient_lists;
  v_sender text := lower(trim(coalesce(p_sender, '')));
begin
  select * into u from public.investor_updates where id = p_update for update;
  if u.id is null or not public.is_org_owner(u.org_id) then
    raise exception 'Only owners can send investor updates.' using errcode = '42501';
  end if;
  if v_sender !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'The sending Gmail address is missing.' using errcode = '22023';
  end if;

  perform set_config('venture.update_send', 'on', true);

  if u.status = 'draft' then
    if length(trim(u.subject)) = 0 then
      raise exception 'Add a subject before sending.' using errcode = '22023';
    end if;
    if length(trim(u.body_html)) = 0 then
      raise exception 'Write the update before sending.' using errcode = '22023';
    end if;
    select * into v_list from public.recipient_lists where id = u.list_id and org_id = u.org_id;
    if v_list.id is null then
      raise exception 'Choose who to send the update to.' using errcode = '22023';
    end if;

    insert into public.update_deliveries (update_id, org_id, email, name, firm)
    select u.id, u.org_id, m.email, m.name, m.firm
    from public.recipient_list_members m
    where m.list_id = v_list.id
    order by m.email;
    if not found then
      raise exception 'The list "%" has nobody on it.', v_list.name using errcode = '22023';
    end if;

    update public.investor_updates
       set status = 'sending', sender_email = v_sender, list_name = v_list.name, sent_at = now()
     where id = u.id;
  elsif u.status in ('partial', 'failed', 'sending') then
    update public.update_deliveries set status = 'pending'
     where update_id = u.id and status = 'failed';
    update public.investor_updates set status = 'sending' where id = u.id;
  else
    raise exception 'This update has already been sent to everyone.' using errcode = 'P0001';
  end if;

  return query select d.* from public.update_deliveries d where d.update_id = u.id and d.status = 'pending' order by d.email;
end $$;

create or replace function public.record_delivery(p_delivery bigint, p_ok boolean, p_gmail_message_id text default null, p_error text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  d public.update_deliveries;
begin
  select * into d from public.update_deliveries where id = p_delivery for update;
  if d.id is null or not public.is_org_owner(d.org_id) then
    raise exception 'Only owners can send investor updates.' using errcode = '42501';
  end if;
  if d.status = 'sent' then
    return;
  end if;
  update public.update_deliveries
     set status = case when p_ok then 'sent' else 'failed' end,
         gmail_message_id = case when p_ok then left(p_gmail_message_id, 200) end,
         error = case when p_ok then null else left(coalesce(nullif(trim(p_error), ''), 'Not sent'), 1000) end,
         attempts = attempts + 1,
         sent_at = case when p_ok then now() end,
         updated_at = now()
   where id = d.id;
end $$;

create or replace function public.finish_update_send(p_update uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  u public.investor_updates;
  v_sent int;
  v_total int;
  v_status text;
begin
  select * into u from public.investor_updates where id = p_update for update;
  if u.id is null or not public.is_org_owner(u.org_id) then
    raise exception 'Only owners can send investor updates.' using errcode = '42501';
  end if;
  if u.status = 'draft' then
    return u.status;
  end if;

  update public.update_deliveries
     set status = 'failed', error = coalesce(error, 'Sending was interrupted'), updated_at = now()
   where update_id = u.id and status = 'pending';

  select count(*) filter (where status = 'sent'), count(*) into v_sent, v_total
  from public.update_deliveries where update_id = u.id;
  v_status := case when v_sent = v_total then 'sent' when v_sent = 0 then 'failed' else 'partial' end;

  perform set_config('venture.update_send', 'on', true);
  update public.investor_updates set status = v_status where id = u.id;
  return v_status;
end $$;

revoke all on function public.begin_update_send(uuid, text), public.record_delivery(bigint, boolean, text, text),
  public.finish_update_send(uuid) from public, anon;
grant execute on function public.begin_update_send(uuid, text), public.record_delivery(bigint, boolean, text, text),
  public.finish_update_send(uuid) to authenticated;
