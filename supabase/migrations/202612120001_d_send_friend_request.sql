-- Create or reopen an invitation under the existing unordered-pair unique index.
begin;

create function public.send_friend_request(p_recipient_id uuid)
returns table (
  id text,
  requester_id uuid,
  recipient_id uuid,
  status text,
  requested_at timestamptz,
  responded_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
#variable_conflict use_column
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_recipient_id is null or p_recipient_id = actor_id then
    raise exception using errcode = '22023', message = 'Invalid invitation recipient';
  end if;

  return query
  insert into public.friendships as f (requester_id, recipient_id, status, requested_at, responded_at)
  values (actor_id, p_recipient_id, 'pending', pg_catalog.clock_timestamp(), null)
  on conflict ((least(requester_id, recipient_id)), (greatest(requester_id, recipient_id)))
  -- The attempted INSERT already allocated a new identity. Old response IDs
  -- must never identify the reopened invitation, even for the same recipient.
  do update set id = excluded.id,
                requester_id = excluded.requester_id,
                recipient_id = excluded.recipient_id,
                status = 'pending',
                requested_at = pg_catalog.clock_timestamp(),
                responded_at = null
  where f.status = 'declined'
  returning f.id::text, f.requester_id, f.recipient_id, f.status::text,
            f.requested_at, f.responded_at;

  if not found then
    raise exception using errcode = '23505', message = 'An active friendship or invitation already exists';
  end if;
end;
$function$;

alter function public.send_friend_request(uuid) owner to postgres;
revoke all on function public.send_friend_request(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.send_friend_request(uuid) to authenticated;

do $$
declare
  target regprocedure := 'public.send_friend_request(uuid)'::regprocedure;
  friendships_table regclass := 'public.friendships'::regclass;
  id_attribute smallint;
begin
  select attnum into id_attribute
  from pg_attribute
  where attrelid = friendships_table and attname = 'id' and not attisdropped
    and attidentity = 'd' and atttypid = 'bigint'::regtype;
  if id_attribute is null or not exists (
    select 1 from pg_sequence
    where seqrelid = pg_get_serial_sequence('public.friendships', 'id')::regclass
      and not seqcycle and seqincrement > 0
  ) then
    raise exception 'Expected an increasing, non-cycling BY DEFAULT friendships identity';
  end if;
  if exists (
    select 1 from pg_constraint
    where contype = 'f' and confrelid = friendships_table and id_attribute = any(confkey)
  ) then
    raise exception 'Cannot rotate friendship IDs while a foreign key references them';
  end if;
  -- Plan the conflict target before commit without executing a write.
  execute 'explain insert into public.friendships (requester_id, recipient_id)
           values (null, null)
           on conflict ((least(requester_id, recipient_id)), (greatest(requester_id, recipient_id)))
           do nothing';
  if has_function_privilege('anon', target, 'EXECUTE')
     or has_function_privilege('service_role', target, 'EXECUTE')
     or not has_function_privilege('authenticated', target, 'EXECUTE')
     or has_function_privilege('authenticated', target, 'EXECUTE WITH GRANT OPTION')
     or exists (
       select 1 from pg_proc p
       cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where p.oid = target and a.privilege_type = 'EXECUTE'
         and a.grantee not in (p.proowner, 'authenticated'::regrole::oid)
     ) then
    raise exception 'Unexpected invitation RPC privileges';
  end if;
end;
$$;

commit;
