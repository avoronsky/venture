-- SAFE and option pool access and rules. Any failed check stops the script with an error.
set role authenticated;
select test.login('owner');
select public.create_organization('Safe Co') as org \gset
insert into public.organization_members (org_id, email, role) values (:'org', 'editor@example.com', 'editor');
insert into public.stakeholders (org_id, name) values (:'org', 'Olympus Fund') returning id as fund \gset
insert into public.safes (org_id, stakeholder_id, amount, currency, cap) values (:'org', :'fund', 1000, 'EUR', 50000) returning id as draft \gset
insert into public.safes (org_id, stakeholder_id, amount, currency, cap, signed_on) values (:'org', :'fund', 1000, 'EUR', 50000, '2026-05-01') returning id as signed \gset
insert into public.option_pools (org_id, name, reserved, approved_on) values (:'org', 'Pool', 100, '2026-01-01');

select test.ok((select cap_type = 'post' from public.safes where id = :'draft'), 'post-money is the default');
select test.fails(format('update public.safes set amount = 50000 where id = %L', :'draft'), 'below_cap', 'the amount must be below the cap');
select test.fails(format('update public.safes set ended_on = ''2026-06-01'', ended_as = ''converted'' where id = %L', :'draft'), 'safes_end', 'a draft cannot convert');
select test.fails(format('update public.safes set ended_on = ''2026-04-01'', ended_as = ''cancelled'' where id = %L', :'signed'), 'safes_end', 'a SAFE cannot end before it is signed');
delete from public.safes where org_id = :'org';
select test.ok((select array_agg(id) = array[:'signed'::uuid] from public.safes where org_id = :'org'), 'only drafts can be deleted');
select test.fails(format('delete from public.stakeholders where id = %L', :'fund'), 'foreign key', 'a holder with a SAFE cannot be deleted');

select test.login('editor');
select test.ok((select count(*) from public.safes) + (select count(*) from public.option_pools) = 0, 'an editor sees no SAFEs or pools');
select test.fails(format('insert into public.safes (org_id, stakeholder_id, amount, currency) values (%L, %L, 1, ''EUR'')', :'org', :'fund'), 'row-level security', 'an editor cannot add a SAFE');
select test.fails(format('insert into public.option_pools (org_id, name, reserved, approved_on) values (%L, ''X'', 1, ''2026-01-01'')', :'org'), 'row-level security', 'an editor cannot add a pool');
select test.login('stranger');
select public.create_organization('Third Co') as third \gset
select test.fails(format('insert into public.safes (org_id, stakeholder_id, amount, currency) values (%L, %L, 1, ''EUR'')', :'third', :'fund'), 'foreign key', 'cannot use another organization''s holder');

select test.login('owner');
delete from public.organizations where id = :'org';
reset role;
select test.ok((select count(*) = 0 from public.safes where org_id = :'org'), 'deleting the organization removes its SAFEs');
