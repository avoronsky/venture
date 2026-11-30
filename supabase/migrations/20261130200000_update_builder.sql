-- The step-by-step update builder: each update keeps the answers it was built from.
--
--   builder  the builder's answers as JSON (version 1): basics, highlights, numbers, product, market,
--            last month's commitments, challenges, next month, asks, sign-off and links. The email in
--            body_html is generated from it. Null for updates written directly as HTML.
-- Starting next month's update from this one carries over the numbers, commitments and open asks.
-- Like the content, the answers can't change once an update is sent.
-- Run after 20261130100000_updates_sent_manually.sql. Safe to run again.

alter table public.investor_updates
  add column if not exists builder jsonb
    check (builder is null or (jsonb_typeof(builder) = 'object' and pg_column_size(builder) <= 200000));

-- Same rules as before; the builder is frozen with the rest of the content once sent.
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
       and (new.subject, new.body_html, new.builder, new.status, new.sender_email, new.list_name, new.sent_at, new.sent_via)
           is not distinct from (old.subject, old.body_html, old.builder, old.status, old.sender_email, old.list_name, old.sent_at, old.sent_via) then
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
