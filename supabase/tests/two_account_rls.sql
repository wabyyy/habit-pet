-- Run with psql -X -v ON_ERROR_STOP=1 -v fixture_sql=/path/to/seed.sql -f this_file.sql
-- The fixture file inserts scratch rows inside this transaction and registers
-- them here. It must contain no transaction control or external side effects.
\set ON_ERROR_STOP on
begin;
create temp table rls_fixture (
  relation text check (relation in ('journals', 'habits', 'activity_logs')),
  account text check (account in ('A', 'B')),
  owner_id uuid not null,
  row_id text not null,
  owner_visible boolean not null,
  primary key (relation, account),
  unique (relation, row_id)
) on commit drop;
\i :fixture_sql

do $$
declare
  fixture record;
  actual bigint;
begin
  if (select count(*) from rls_fixture) <> 6
     or (select count(distinct owner_id) from rls_fixture) <> 2
     or exists (
       select 1 from rls_fixture group by account having count(distinct owner_id) <> 1
     )
     or exists (
       select 1 from rls_fixture
       where relation <> 'activity_logs' and not owner_visible
     ) then
    raise exception 'Expected two distinct owners and six fixture rows';
  end if;

  -- Establish that each target actually exists before querying under RLS.
  for fixture in select * from rls_fixture loop
    execute format('select count(*) from public.%I where id::text = $1 and user_id = $2',
                   fixture.relation)
      into actual using fixture.row_id, fixture.owner_id;
    if actual <> 1 then
      raise exception 'Missing or misowned % fixture for %', fixture.relation, fixture.account;
    end if;
  end loop;
end
$$;

grant select on rls_fixture to authenticated;
set local role authenticated;
do $$
declare
  actor record;
  fixture record;
  actual bigint;
  expected bigint;
begin
  for actor in select distinct account, owner_id from rls_fixture loop
    perform set_config('request.jwt.claim.sub', actor.owner_id::text, true);
    perform set_config('request.jwt.claims',
      jsonb_build_object('sub', actor.owner_id, 'role', 'authenticated')::text, true);
    if auth.uid() is distinct from actor.owner_id then
      raise exception 'auth.uid() does not match the test actor';
    end if;

    for fixture in select * from rls_fixture loop
      expected := case when fixture.account = actor.account and fixture.owner_visible then 1 else 0 end;
      begin
        execute format('select count(*) from public.%I where id::text = $1', fixture.relation)
          into actual using fixture.row_id;
      exception when insufficient_privilege then
        actual := 0;
      end;
      if actual <> expected then
        raise exception '% account % reading % fixture expected %, got %',
          fixture.relation, actor.account, fixture.account, expected, actual;
      end if;

      if fixture.relation = 'journals' then
        expected := case when fixture.account = actor.account then 1 else 0 end;
        begin
          update public.journals set mood = mood where id::text = fixture.row_id;
          get diagnostics actual = row_count;
        exception when insufficient_privilege then
          actual := 0;
        end;
        if actual <> expected then
          raise exception 'Account % updating journal % expected %, got %',
            actor.account, fixture.account, expected, actual;
        end if;
      end if;
    end loop;
  end loop;
end
$$;
reset role;
rollback;
