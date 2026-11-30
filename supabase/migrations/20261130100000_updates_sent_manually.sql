-- Recording an investor update that was sent outside the app.
--
-- Until Gmail sending is set up, owners write the update here, copy it into their own email, and
-- mark it as sent. That keeps it in the history and lets the next update start from it.
--   sent_via    'gmail' (sent by the app, with a delivery per recipient) or 'manual' (marked as sent)
--   mark_update_sent(update)       a draft becomes sent, recorded as sent manually; owners only
--   reopen_manual_update(update)   undo that: back to a draft; only for manual ones; owners only
-- Run after 20261129100000_investor_updates_owners_only.sql. Safe to run again.

alter table public.investor_updates
  add column if not exists sent_via text check (sent_via in ('gmail', 'manual'));

-- Updates already sent were sent by the app.
do $$
begin
  perform set_config('venture.update_send', 'on', true);
  update public.investor_updates set sent_via = 'gmail' where status <> 'draft' and sent_via is null;
end $$;

-- Same rules as before, with sent_via protected like the other sending fields.
create or replace function public.investor_updates_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.author_email := nullif(public.jwt_email(), '');
    new.sender_email := null;
    new.list_name := null;
    new.sent_at := null;
    new.sent_via := null;
    return new;
  end if;

  if new.org_id is distinct from old.org_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.author_email is distinct from old.author_email then
    raise exception 'That part of an update cannot be changed.' using errcode = 'P0001';
  end if;
  if current_setting('venture.update_send', true) is distinct from 'on' then
    -- Deleting a list clears list_id on the updates sent to it (list_name keeps its name).
    if old.status <> 'draft' and new.list_id is null
       and (new.subject, new.body_html, new.status, new.sender_email, new.list_name, new.sent_at, new.sent_via)
           is not distinct from (old.subject, old.body_html, old.status, old.sender_email, old.list_name, old.sent_at, old.sent_via) then
      return new;
    end if;
    if old.status <> 'draft' then
      raise exception 'This update has already been sent and can''t be changed.' using errcode = 'P0001';
    end if;
    if new.status is distinct from old.status or new.sender_email is distinct from old.sender_email
       or new.list_name is distinct from old.list_name or new.sent_at is distinct from old.sent_at
       or new.sent_via is distinct from old.sent_via then
      raise exception 'Use Send or Mark as sent to send an update.' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- An app send records itself as sent via Gmail (otherwise unchanged from the owners-only version).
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
       set status = 'sending', sender_email = v_sender, list_name = v_list.name, sent_at = now(), sent_via = 'gmail'
     where id = u.id;
  elsif u.status in ('partial', 'failed', 'sending') and u.sent_via is distinct from 'manual' then
    update public.update_deliveries set status = 'pending'
     where update_id = u.id and status = 'failed';
    update public.investor_updates set status = 'sending' where id = u.id;
  else
    raise exception 'This update has already been sent.' using errcode = 'P0001';
  end if;

  return query select d.* from public.update_deliveries d where d.update_id = u.id and d.status = 'pending' order by d.email;
end $$;

-- A draft sent from your own email: it becomes sent, keeps the chosen list's name, and has no
-- per-recipient deliveries (the app didn't send it, so it doesn't know who received it).
create or replace function public.mark_update_sent(p_update uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  u public.investor_updates;
begin
  select * into u from public.investor_updates where id = p_update for update;
  if u.id is null or not public.is_org_owner(u.org_id) then
    raise exception 'Only owners can send investor updates.' using errcode = '42501';
  end if;
  if u.status <> 'draft' then
    raise exception 'This update has already been sent.' using errcode = 'P0001';
  end if;
  if length(trim(u.subject)) = 0 or length(trim(u.body_html)) = 0 then
    raise exception 'Add a subject and write the update first.' using errcode = '22023';
  end if;

  perform set_config('venture.update_send', 'on', true);
  update public.investor_updates
     set status = 'sent', sent_via = 'manual', sent_at = now(),
         list_name = (select l.name from public.recipient_lists l where l.id = u.list_id and l.org_id = u.org_id)
   where id = u.id;
end $$;

-- Undo Mark as sent, e.g. clicked too early. Only for updates marked manually, which have no deliveries.
create or replace function public.reopen_manual_update(p_update uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  u public.investor_updates;
begin
  select * into u from public.investor_updates where id = p_update for update;
  if u.id is null or not public.is_org_owner(u.org_id) then
    raise exception 'Only owners can change investor updates.' using errcode = '42501';
  end if;
  if u.sent_via is distinct from 'manual' then
    raise exception 'Only an update marked as sent by hand can go back to drafts.' using errcode = 'P0001';
  end if;

  perform set_config('venture.update_send', 'on', true);
  update public.investor_updates
     set status = 'draft', sent_via = null, sent_at = null, list_name = null
   where id = u.id;
end $$;

revoke all on function public.mark_update_sent(uuid), public.reopen_manual_update(uuid) from public, anon;
grant execute on function public.mark_update_sent(uuid), public.reopen_manual_update(uuid) to authenticated;
revoke all on function public.begin_update_send(uuid, text) from public, anon;
grant execute on function public.begin_update_send(uuid, text) to authenticated;
