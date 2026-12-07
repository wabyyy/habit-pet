-- Review only. Confirm the catalog and run rolled-back tests in a test database.
-- For CLI verification use psql -X -v ON_ERROR_STOP=1 with this file.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
lock table public.friendships in access exclusive mode;

do $$
declare
  rel regclass := 'public.friendships'::regclass;
  seq regclass := pg_get_serial_sequence('public.friendships', 'id')::regclass;
  rpc_signatures constant text[] := array[
    'public.search_user_by_friend_code(text)',
    'public.respond_friend_request(bigint,text)',
    'public.remove_friend(bigint)'
  ];
  rpc_signature text;
  rpc regprocedure;
  rpc_owners oid[];
  owner_acl_before jsonb;
  owner_acl_after jsonb;
  policy_row record;
  policy_expr text;
  clauses text[];
  insert_policy_seen boolean := false;
  select_policy_seen boolean := false;
  authenticated_oid oid := 'authenticated'::regrole::oid;
  status_default text;
  pending_literal text;
  requested_at_default text;
  owner_table_privileges constant text[] :=
    array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']
    || case when current_setting('server_version_num')::int >= 170000
            then array['MAINTAIN'] else array[]::text[] end;
  -- Compare rights on only the objects whose ACL is being changed.
  owner_acl_query constant text := $acl$
    select jsonb_agg(jsonb_build_array(
      r.role_oid,
      array(select has_table_privilege(r.role_oid, $2, privilege)
        from unnest($4::text[]) p(privilege)
        order by privilege),
      array(select has_column_privilege(r.role_oid, $2, a.attnum, p.privilege)
        from pg_attribute a cross join
          unnest(array['SELECT','INSERT','UPDATE']) p(privilege)
        where a.attrelid = $2 and a.attnum > 0 and not a.attisdropped
        order by a.attnum, p.privilege),
      array(select has_sequence_privilege(r.role_oid, $3, privilege)
        from unnest(array['USAGE','SELECT','UPDATE']) p(privilege)
        order by privilege)
    ) order by r.role_oid)
    from unnest($1::oid[]) r(role_oid)
  $acl$;
  col record;
  role_name text;
begin
  if not (select relrowsecurity from pg_class where oid = rel) then
    raise exception 'Expected RLS enabled on public.friendships';
  end if;
  if (select count(*) from pg_policy where polrelid = rel) <> 2 then
    raise exception 'Expected exactly one INSERT and one SELECT policy on public.friendships';
  end if;
  for policy_row in
    select polname, polcmd, polpermissive, polroles,
           pg_get_expr(polqual, polrelid) as using_expr,
           pg_get_expr(polwithcheck, polrelid) as check_expr
    from pg_policy where polrelid = rel
  loop
    if not policy_row.polpermissive
       or policy_row.polroles not in (array[0::oid], array[authenticated_oid]) then
      raise exception 'Unexpected friendships RLS mode or roles for %', policy_row.polname;
    end if;
    if policy_row.polcmd = 'a' and not insert_policy_seen
       and policy_row.using_expr is null and policy_row.check_expr is not null then
      policy_expr := policy_row.check_expr;
    elsif policy_row.polcmd = 'r' and not select_policy_seen
       and policy_row.using_expr is not null and policy_row.check_expr is null then
      policy_expr := policy_row.using_expr;
    else
      raise exception 'Unexpected friendships RLS command or expression for %', policy_row.polname;
    end if;

    -- Accept only the reviewed predicates. Ignore grouping, whitespace, and the
    -- standard uncorrelated SELECT wrapper sometimes used around auth.uid().
    if strpos(replace(policy_expr, '''pending''::text', ''), '''') > 0 then
      raise exception 'Unexpected literal in friendships RLS policy %', policy_row.polname;
    end if;
    policy_expr := regexp_replace(policy_expr,
      $pattern$\([[:space:]]*SELECT[[:space:]]+auth\.uid\(\)[[:space:]]+AS[[:space:]]+uid[[:space:]]*\)$pattern$,
      'auth.uid()', 'gi');
    policy_expr := regexp_replace(policy_expr, '[[:space:]()]', '', 'g');

    if policy_row.polcmd = 'a' then
      clauses := array(
        select case predicate
          when 'requester_id=auth.uid' then 'auth.uid=requester_id'
          when '''pending''::text=status' then 'status=''pending''::text'
          else predicate
        end
        from unnest(string_to_array(policy_expr, 'AND')) p(predicate)
      );
      if cardinality(clauses) <> 3
         or not (clauses @> array['auth.uid=requester_id','status=''pending''::text','responded_atISNULL']) then
        raise exception 'Unexpected friendships INSERT RLS predicate for %', policy_row.polname;
      end if;
      insert_policy_seen := true;
    else
      clauses := array(
        select case predicate
          when 'requester_id=auth.uid' then 'auth.uid=requester_id'
          when 'recipient_id=auth.uid' then 'auth.uid=recipient_id'
          else predicate
        end
        from unnest(string_to_array(policy_expr, 'OR')) p(predicate)
      );
      if not (cardinality(clauses) = 2
              and clauses @> array['auth.uid=requester_id','auth.uid=recipient_id'])
         and policy_expr not in ('auth.uid=ANYARRAY[requester_id,recipient_id]',
                                 'auth.uid=ANYARRAY[recipient_id,requester_id]') then
        raise exception 'Unexpected friendships SELECT RLS predicate for %', policy_row.polname;
      end if;
      select_policy_seen := true;
    end if;
  end loop;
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
  -- Inspect canonical definitions without evaluating arbitrary default expressions.
  select pg_get_expr(d.adbin, d.adrelid),
         format('%L::%s', 'pending', format_type(a.atttypid, null))
    into status_default, pending_literal
  from pg_attrdef d join pg_attribute a
    on a.attrelid = d.adrelid and a.attnum = d.adnum
  where a.attrelid = rel and a.attname = 'status';
  if status_default is null or status_default <> pending_literal then
    raise exception 'Expected friendships.status to default to a literal pending value';
  end if;

  select pg_get_expr(d.adbin, d.adrelid) into requested_at_default
  from pg_attrdef d join pg_attribute a
    on a.attrelid = d.adrelid and a.attnum = d.adnum
  where a.attrelid = rel and a.attname = 'requested_at';
  if requested_at_default is null or requested_at_default not in
      ('now()', 'CURRENT_TIMESTAMP', 'transaction_timestamp()') then
    raise exception 'Expected friendships.requested_at to default to the transaction timestamp';
  end if;

  foreach rpc_signature in array rpc_signatures loop
    rpc := to_regprocedure(rpc_signature);
    if rpc is null or not exists (
      select 1 from pg_proc p join pg_roles owner_role on owner_role.oid = p.proowner
      where p.oid = rpc and p.prosecdef and p.prokind = 'f'
        and owner_role.rolname = 'postgres'
        and has_schema_privilege(owner_role.oid, 'public', 'USAGE')
    ) then
      raise exception 'Expected SECURITY DEFINER RPC % owned by postgres', rpc_signature;
    end if;
  end loop;

  select array_agg(distinct p.proowner) into rpc_owners
  from unnest(rpc_signatures) s(signature)
  join pg_proc p on p.oid = to_regprocedure(s.signature);
  execute owner_acl_query into owner_acl_before
    using rpc_owners, rel::oid, seq::oid, owner_table_privileges;

  revoke all privileges on table public.friendships from public, anon, authenticated;
  revoke all privileges (id, requester_id, recipient_id, status, requested_at, responded_at)
    on table public.friendships from public, anon, authenticated;
  execute format('revoke all privileges on sequence %s from public, anon, authenticated', seq);

  grant select on table public.friendships to authenticated;
  grant insert (requester_id, recipient_id) on table public.friendships to authenticated;

  execute owner_acl_query into owner_acl_after
    using rpc_owners, rel::oid, seq::oid, owner_table_privileges;
  if owner_acl_before is distinct from owner_acl_after then
    raise exception 'Friendship grants would change effective privileges of an existing RPC owner';
  end if;

  -- Change only caller ACLs on these exact signatures. Preserve definitions and owners.
  foreach rpc_signature in array rpc_signatures loop
    rpc := to_regprocedure(rpc_signature);
    execute format('revoke execute on function %s from public, anon', rpc);
    execute format('revoke grant option for execute on function %s from authenticated', rpc);
    execute format('grant execute on function %s to authenticated', rpc);

    if has_function_privilege('anon', rpc, 'EXECUTE')
       or not has_function_privilege('authenticated', rpc, 'EXECUTE')
       or has_function_privilege('authenticated', rpc, 'EXECUTE WITH GRANT OPTION')
       or exists (
         select 1 from pg_proc p
         cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
         where p.oid = rpc and acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
       ) then
      raise exception 'Unexpected effective EXECUTE privileges on %', rpc_signature;
    end if;
  end loop;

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
