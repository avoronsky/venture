-- Cap table access and ledger rules. Any failed check stops the script with an error.
create schema test;
grant usage on schema test to authenticated;
create function test.login(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5(who)::uuid, 'email', who || '@example.com')::text, false);
end $$;
create function test.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;
create function test.fails(stmt text, pattern text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    perform test.ok(sqlerrm ~* pattern, what || ' [' || sqlerrm || ']');
    return;
  end;
  raise exception 'FAILED (nothing was refused): %', what;
end $$;

insert into auth.users select md5(n)::uuid from unnest(array['owner', 'editor', 'viewer', 'stranger']) n;
set role authenticated;

select test.login('stranger');
select public.create_organization('Other Co') as other \gset
insert into public.share_classes (org_id, name) values (:'other', 'Common') returning id as other_class \gset

select test.login('owner');
select public.create_organization('Mars Rovers Inc.') as org \gset
insert into public.organization_members (org_id, email, role)
values (:'org', 'editor@example.com', 'editor'), (:'org', 'viewer@example.com', 'viewer');
insert into public.share_classes (org_id, name, nominal_value) values (:'org', 'Common', 0.01) returning id as class \gset
insert into public.stakeholders (org_id, name, kind) values (:'org', 'Ada', 'founder') returning id as ada \gset
insert into public.stakeholders (org_id, name, kind) values (:'org', 'Ben', 'founder') returning id as ben \gset

insert into public.share_entries (org_id, class_id, kind, to_id, shares, occurred_on, author_email)
values (:'org', :'class', 'issue', :'ada', 600, '2026-01-10', 'forged@example.com') returning id as issue \gset
insert into public.share_entries (org_id, class_id, kind, from_id, to_id, shares, occurred_on)
values (:'org', :'class', 'transfer', :'ada', :'ben', 200, '2026-03-01') returning id as transfer \gset
select test.ok((select author_email = 'owner@example.com' from public.share_entries where id = :issue), 'the author is the signed-in user');

select test.fails(format('insert into public.share_entries (org_id, class_id, kind, from_id, to_id, shares, occurred_on) values (%L,%L,''transfer'',%L,%L,401,''2026-04-01'')', :'org', :'class', :'ada', :'ben'), 'enough shares', 'cannot transfer more than is held');
select test.fails(format('insert into public.share_entries (org_id, class_id, kind, from_id, shares, occurred_on) values (%L,%L,''cancel'',%L,450,''2026-02-01'')', :'org', :'class', :'ada'), 'enough shares on 2026-03-01', 'a backdated entry cannot break a later one');
select test.fails(format('update public.share_entries set voided_at = now() where id = %s', :issue), 'enough shares', 'cannot void an issue that a transfer relies on');
select test.fails(format('update public.share_entries set shares = 1 where id = %s', :transfer), 'can''t be changed', 'entries cannot be edited');
select test.fails(format('update public.share_entries set voided_at = now(), shares = 1 where id = %s', :transfer), 'can''t be changed', 'voiding cannot smuggle in an edit');
select test.fails(format('insert into public.share_entries (org_id, class_id, kind, to_id, shares, occurred_on) values (%L,%L,''issue'',%L,1,''2026-04-01'')', :'org', :'other_class', :'ada'), 'foreign key', 'cannot use another organization''s class');
select test.fails(format('delete from public.stakeholders where id = %L', :'ada'), 'foreign key', 'a holder with entries cannot be deleted');
select test.fails(format('insert into public.stakeholders (org_id, name) values (%L, '' ada '')', :'org'), 'duplicate key', 'holder names are unique');

delete from public.share_entries where id = :transfer;
select test.ok((select count(*) = 2 from public.share_entries), 'entries cannot be deleted');
update public.share_entries set voided_at = now() where id = :transfer;
select test.ok((select voided_by = 'owner@example.com' from public.share_entries where id = :transfer), 'voiding records who did it');
select test.fails(format('update public.share_entries set voided_at = null where id = %s', :transfer), 'can''t be changed', 'a voided entry stays voided');

-- The holder outlives the pipeline investor it came from.
select id as round from public.rounds where org_id = :'org' \gset
insert into public.investors (org_id, round_id, name) values (:'org', :'round', 'Olympus Fund') returning id as investor \gset
insert into public.stakeholders (org_id, name, investor_id) values (:'org', 'Olympus Fund', :'investor');
select test.login('stranger');
select test.fails(format('insert into public.stakeholders (org_id, name, investor_id) values (%L, ''X'', %L)', :'other', :'investor'), 'another organization', 'cannot link another organization''s investor');
select test.login('owner');
delete from public.rounds where id = :'round';
select test.ok((select investor_id is null from public.stakeholders where name = 'Olympus Fund'), 'deleting a round keeps the holder');

select test.login(who), test.ok(
  (select count(*) from public.stakeholders where org_id = :'org')
  + (select count(*) from public.share_classes where org_id = :'org')
  + (select count(*) from public.share_entries where org_id = :'org') = 0, who || ' sees nothing')
from unnest(array['editor']) who;
select test.fails(format('insert into public.stakeholders (org_id, name) values (%L, ''X'')', :'org'), 'row-level security', 'an editor cannot add holders');
select test.fails(format('insert into public.share_entries (org_id, class_id, kind, to_id, shares, occurred_on) values (%L,%L,''issue'',%L,1,''2026-04-01'')', :'org', :'class', :'ada'), 'row-level security', 'an editor cannot issue shares');
select test.login('viewer');
select test.ok((select count(*) = 0 from public.share_entries), 'a viewer sees no entries');
select test.login('stranger');
select test.ok((select count(*) = 0 from public.stakeholders), 'other organizations see no holders');

select test.login('owner');
delete from public.organizations where id = :'org';
reset role;
select test.ok((select count(*) = 0 from public.share_entries where org_id = :'org'), 'deleting the organization removes its ledger');
