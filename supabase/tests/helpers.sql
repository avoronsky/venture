-- Sign in as someone, and check that something holds or is refused.
create schema test;
grant usage on schema test to authenticated, anon;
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
