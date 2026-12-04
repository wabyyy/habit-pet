-- Run after the migration on a test database.
-- psql -X -v ON_ERROR_STOP=1 -v fixture_sql=/path/to/seed.sql -f this_file.sql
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
  identity_sequence regclass := pg_get_serial_sequence('public.journals', 'id')::regclass;
  fixture record;
  actual bigint;
begin
  if identity_sequence is null
     or has_sequence_privilege('anon', identity_sequence, 'USAGE, SELECT, UPDATE')
     or has_sequence_privilege('authenticated', identity_sequence, 'USAGE, SELECT, UPDATE') then
    raise exception 'Expected no direct sequence access for either API role';
  end if;

  if exists (
    select 1
    from unnest(array['postgres', 'service_role']) as roles(role_name)
    cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as privileges(privilege)
    where not has_sequence_privilege(role_name, identity_sequence, privilege)
  ) then
    raise exception 'Expected existing sequence access for postgres and service_role';
  end if;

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
set local role anon;
do $$
begin
  begin
    perform id from public.journals limit 1;
    raise exception 'Expected anonymous journal reads to fail with insufficient_privilege';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
reset role;

set local role authenticated;
do $$
declare
  actor record;
  fixture record;
  actual bigint;
  expected bigint;
  inserted_id bigint;
  available_date date;
begin
  for actor in select distinct account, owner_id from rls_fixture loop
    perform set_config('request.jwt.claim.sub', actor.owner_id::text, true);
    perform set_config('request.jwt.claims',
      jsonb_build_object('sub', actor.owner_id, 'role', 'authenticated')::text, true);
    if auth.uid() is distinct from actor.owner_id then
      raise exception 'auth.uid() does not match the test actor';
    end if;

    select date '2099-01-01' + day_offset
      into strict available_date
    from generate_series(0, 365) as days(day_offset)
    where not exists (
      select 1 from public.journals
      where user_id = actor.owner_id and entry_date = date '2099-01-01' + day_offset
    )
    order by day_offset
    limit 1;

    insert into public.journals (user_id, entry_date, mood, content)
      values (actor.owner_id, available_date, 'test', 'Identity fixture')
      returning id into strict inserted_id;
    if inserted_id is null or not exists (
      select 1 from public.journals
      where id = inserted_id and user_id = actor.owner_id
        and entry_date = available_date and mood = 'test' and content = 'Identity fixture'
    ) then
      raise exception 'Expected a generated and readable journal for account %', actor.account;
    end if;

    update public.journals set mood = 'updated', content = 'Identity fixture updated'
      where id = inserted_id;
    get diagnostics actual = row_count;
    if actual <> 1 or not exists (
      select 1 from public.journals where id = inserted_id
        and mood = 'updated' and content = 'Identity fixture updated'
    ) then
      raise exception 'Expected saved journal changes for account %', actor.account;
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
          update public.journals set mood = 'isolation-test' where id::text = fixture.row_id;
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
