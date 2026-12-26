-- Filing option agreements with the tax office, for countries that ask for it.
--
--   option_pools.filing_days   working days after signing within which an agreement must be filed. 0 = no such rule.
--   option_grants.signature    how the agreement was signed. Qualified digital signatures and notarized
--                              agreements don't need filing. Null = not recorded yet, treated as needing it.
--   option_grants.filed_on     when it was filed
--
-- The due date is worked out in the app (src/lib/calendar.ts). Run after 20261226170000_options.sql.
alter table public.option_pools
  add column filing_days int not null default 0 check (filing_days between 0 and 90);

alter table public.option_grants
  add column signature text check (signature in ('qualified', 'notarized', 'other')),
  add column filed_on date check (filed_on <= date '2100-12-31'),
  add constraint grants_filed check (filed_on is null or (signed_on is not null and filed_on >= signed_on));
