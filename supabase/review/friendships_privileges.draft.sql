-- Review only. Confirm the catalog and run rolled-back tests in a test database.
begin;
set local lock_timeout = '5s';
lock table public.friendships in access exclusive mode;

do $$
declare
  rel regclass := 'public.friendships'::regclass;
  seq regclass := pg_get_serial_sequence('public.friendships', 'id')::regclass;
  col record;
  role_name text;
begin
  if not (select relrowsecurity from pg_class where oid = rel) then
    raise exception 'Expected RLS enabled on public.friendships';
  end if;
  if seq is null or not exists (
    select 1 from pg_attribute
    where attrelid = rel and attname = 'id' and attidentity = 'd'
      and atttypid = 'bigint'::regtype and not attisdropped
  ) then
    raise exception 'Expected bigint BY DEFAULT identity on public.friendships.id';
  end if;
  if (select array_agg(attname::text order by attname::text)
      from pg_attribute where attrelid = rel and attnum > 0 and not attisdropped)
      is distinct from array['id','recipient_id','requested_at','requester_id','responded_at','status'] then
    raise exception 'Unexpected friendships columns; re-review column grants';
  end if;
  if (select count(*) from pg_attrdef d join pg_attribute a
      on a.attrelid = d.adrelid and a.attnum = d.adnum
      where a.attrelid = rel and a.attname in ('status','requested_at')) <> 2 then
    raise exception 'Confirm status and requested_at defaults before enabling narrow INSERT';
  end if;

  revoke all privileges on table public.friendships from public, anon, authenticated;
  revoke all privileges (id, requester_id, recipient_id, status, requested_at, responded_at)
    on table public.friendships from public, anon, authenticated;
  execute format('revoke all privileges on sequence %s from public, anon, authenticated', seq);

  grant select on table public.friendships to authenticated;
  grant insert (requester_id, recipient_id) on table public.friendships to authenticated;

  -- Effective checks include immediate inheritance and PUBLIC privileges.
  foreach role_name in array array['anon','authenticated'] loop
    if has_sequence_privilege(role_name, seq, 'USAGE,SELECT,UPDATE')
       or has_table_privilege(role_name, rel, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege(role_name, rel, 'UPDATE,REFERENCES')
       or has_any_column_privilege(role_name, rel, 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION') then
      raise exception 'Unexpected effective friendships table/sequence grants for %', role_name;
    end if;
    if current_setting('server_version_num')::int >= 170000 then
      if has_table_privilege(role_name, rel, 'MAINTAIN') then
        raise exception 'Unexpected effective friendships MAINTAIN grant for %', role_name;
      end if;
    end if;
    if role_name = 'anon' and has_any_column_privilege(role_name, rel, 'SELECT,INSERT') then
      raise exception 'Anonymous role retains effective friendships privileges';
    end if;
  end loop;

  if not has_table_privilege('authenticated', rel, 'SELECT') then
    raise exception 'Expected authenticated SELECT on friendships';
  end if;
  for col in select attnum, attname from pg_attribute
             where attrelid = rel and attnum > 0 and not attisdropped
  loop
    if has_column_privilege('authenticated', rel, col.attnum, 'INSERT')
        is distinct from (col.attname in ('requester_id','recipient_id')) then
      raise exception 'Unexpected effective INSERT grant on friendships.%', col.attname;
    end if;
  end loop;
end
$$;

commit;
