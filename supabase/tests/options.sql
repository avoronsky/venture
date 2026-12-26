-- Option grant rules, and who can see what. Any failed check stops the script with an error.
set role authenticated;
select test.login('owner');
select public.create_organization('Option Co') as org \gset
insert into public.organization_members (org_id, email, role) values (:'org', 'editor@example.com', 'editor');
insert into public.share_classes (org_id, name, nominal_value) values (:'org', 'Common', 1) returning id as class \gset
insert into public.option_pools (org_id, name, reserved, approved_on, holding_months) values (:'org', 'Pool', 100, '2020-01-01', 36) returning id as pool \gset
insert into public.stakeholders (org_id, name, kind, email) values (:'org', 'Eve', 'employee', 'eve@example.com') returning id as eve \gset
insert into public.stakeholders (org_id, name, kind, email) values (:'org', 'Sam', 'advisor', 'sam@example.com') returning id as sam \gset
insert into public.stakeholders (org_id, name, kind) values (:'org', 'No Email', 'employee') returning id as nomail \gset

insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, signed_on, vesting_start, note)
values (:'org', :'pool', :'eve', :'class', 60, 1, '2021-01-15', '2021-01-01', 'private note') returning id as g_eve \gset
insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, vesting_start)
values (:'org', :'pool', :'sam', :'class', 30, 1, '2021-01-01') returning id as g_sam \gset
insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, signed_on, vesting_start)
values (:'org', :'pool', :'nomail', :'class', 5, 1, '2021-01-15', '2021-01-01');

-- Pool
select test.fails(format('insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, vesting_start) values (%L,%L,%L,%L,6,1,''2021-01-01'')', :'org', :'pool', :'sam', :'class'), 'pool has 100', 'grants and drafts cannot exceed the pool');
select test.fails(format('update public.option_pools set reserved = 94 where id = %L', :'pool'), 'would need 95', 'the pool cannot shrink below its grants');
select test.fails(format('update public.option_grants set cliff_months = 49 where id = %L', :'g_eve'), 'grants_cliff', 'the cliff cannot outlast vesting');
select test.fails(format('delete from public.option_pools where id = %L', :'pool'), 'foreign key', 'a pool with grants cannot be deleted');

-- Exercise
\set ex 'insert into public.share_entries (org_id, class_id, kind, to_id, shares, occurred_on, grant_id) values (%L,%L,''issue'',%L,%s,%L,%L)'
select test.fails(format(:'ex', :'org', :'class', :'sam', 1, '2022-01-01', :'g_sam'), 'before the grant is signed', 'a draft cannot be exercised');
select test.fails(format(:'ex', :'org', :'class', :'eve', 1, '2021-01-14', :'g_eve'), 'before the grant is signed', 'no exercise before signing');
select test.fails(format(:'ex', :'org', :'class', :'sam', 1, '2022-06-01', :'g_eve'), 'grant''s holder', 'shares go to the grant''s holder');
select test.fails(format(:'ex', :'org', :'class', :'eve', 61, '2022-06-01', :'g_eve'), 'more options', 'no exercise beyond the grant');
insert into public.share_entries (org_id, class_id, kind, to_id, shares, occurred_on, grant_id) values (:'org', :'class', 'issue', :'eve', 20, '2024-06-01', :'g_eve') returning id as ex1 \gset
select test.fails(format('update public.option_grants set options = 19 where id = %L', :'g_eve'), 'already exercised', 'a grant cannot shrink below what was exercised');
select test.fails(format('update public.option_grants set stakeholder_id = %L where id = %L', :'sam', :'g_eve'), 'can''t change', 'an exercised grant keeps its holder');
select test.fails(format('insert into public.share_entries (org_id, class_id, kind, from_id, shares, occurred_on, grant_id) values (%L,%L,''cancel'',%L,1,''2024-07-01'',%L)', :'org', :'class', :'eve', :'g_eve'), 'grant_issue', 'only an issue can be an exercise');


-- Filing the agreement
select test.fails(format('update public.option_grants set filed_on = ''2021-01-14'' where id = %L', :'g_eve'), 'grants_filed', 'an agreement cannot be filed before it is signed');
select test.fails(format('update public.option_grants set filed_on = ''2021-01-20'' where id = %L', :'g_sam'), 'grants_filed', 'a draft cannot be filed');
update public.option_grants set signature = 'other', filed_on = '2021-01-20' where id = :'g_eve';
-- What the person sees
select test.login('eve');
select test.ok(jsonb_array_length(public.my_equity()) = 1, 'a person sees only their own grant');
select test.ok(public.my_equity() #>> '{0,grant,options}' = '60' and public.my_equity() #>> '{0,exercises,0,shares}' = '20' and public.my_equity() #>> '{0,holding_months}' = '36', 'with its terms and exercises');
select test.ok(public.my_equity()::text !~ 'private note|reserved|Sam', 'without notes, pool size or other people');
select test.ok((select count(*) from public.option_grants) + (select count(*) from public.option_pools) + (select count(*) from public.stakeholders)
             + (select count(*) from public.share_entries) + (select count(*) from public.vesting_adjustments) + (select count(*) from public.organizations)
             + (select count(*) from public.investors) = 0, 'and no table behind it');
select test.login('sam');
select test.ok(public.my_equity() = '[]', 'a draft is not shown to the person');
select test.login('stranger');
select test.ok(public.my_equity() = '[]', 'someone without grants sees nothing');
select set_config('request.jwt.claims', '{}', false);
select test.ok(public.my_equity() = '[]', 'a sign-in without an email matches nobody');

select test.login('editor');
select test.ok((select count(*) from public.option_grants) = 0 and public.my_equity() = '[]', 'an editor sees no grants');
select test.fails(format('insert into public.vesting_adjustments (org_id, grant_id, kind, occurred_on, options) values (%L,%L,''accelerate'',''2022-01-01'',1)', :'org', :'g_eve'), 'row-level security', 'an editor cannot accelerate vesting');
update public.option_grants set options = 61 where id = :'g_eve';

-- Leaving
select test.login('owner');
select test.ok((select options = 60 from public.option_grants where id = :'g_eve'), 'an editor cannot change a grant');
select test.fails(format('update public.option_grants set ended_on = ''2024-07-01'' where id = %L', :'g_eve'), 'grants_end', 'ending needs the kept options and a deadline');
select test.fails(format('update public.option_grants set ended_on = ''2024-07-01'', ended_vested = 19, exercise_until = ''2024-09-01'' where id = %L', :'g_eve'), 'already exercised', 'the kept options include exercised ones');
update public.option_grants set ended_on = '2024-07-01', ended_vested = 50, exercise_until = '2024-09-01' where id = :'g_eve';
select test.fails(format(:'ex', :'org', :'class', :'eve', 1, '2024-09-02', :'g_eve'), 'until 2024-09-01', 'no exercise after the deadline');
select test.fails(format(:'ex', :'org', :'class', :'eve', 31, '2024-08-01', :'g_eve'), 'more options', 'no exercise beyond what was kept');
-- Eve's deadline has passed, so 40 of her 60 are back: 100 - 20 - 30 - 5 = 45 free.
insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, vesting_start)
values (:'org', :'pool', :'sam', :'class', 45, 1, '2021-01-01') returning id as g_sam2 \gset
select test.ok(true, 'lapsed options return to the pool');
select test.fails(format('update public.option_grants set ended_on = null, ended_vested = null, exercise_until = null where id = %L', :'g_eve'), 'would need', 'a grant cannot be reopened once its options are used again');
select test.fails(format(:'ex', :'org', :'class', :'eve', 1, '2024-08-01', :'g_eve'), 'would need', 'nor exercised late with a backdated entry');
update public.share_entries set voided_at = now() where id = :ex1;
select test.ok((select sum(shares) is null from public.share_entries where grant_id = :'g_eve' and voided_at is null), 'voiding the entry undoes the exercise');

delete from public.option_grants where org_id = :'org';
select test.ok((select count(*) = 2 from public.option_grants where org_id = :'org'), 'only drafts can be deleted');
select test.login('stranger');
select public.create_organization('Fourth Co') as other \gset
insert into public.share_classes (org_id, name) values (:'other', 'Common') returning id as oclass \gset
insert into public.stakeholders (org_id, name) values (:'other', 'Me') returning id as ome \gset
select test.fails(format('insert into public.option_grants (org_id, pool_id, stakeholder_id, class_id, options, exercise_price, vesting_start) values (%L,%L,%L,%L,1,1,''2021-01-01'')', :'other', :'pool', :'ome', :'oclass'), 'foreign key', 'cannot grant from another organization''s pool');

select test.login('owner');
delete from public.organizations where id = :'org';
reset role;
select test.ok((select count(*) = 0 from public.option_grants where org_id = :'org'), 'deleting the organization removes its grants');
set role anon;
select test.fails('select public.my_equity()', 'permission denied', 'signed-out visitors cannot call my_equity');
reset role;
