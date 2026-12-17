begin;

-- Resolve the C transaction's persisted friend-feed marker before deployment.
-- LIMIT 0 validates the column without reading interaction rows.
do $$
begin
  perform i.friend_feed_date from public.pet_interactions i limit 0;
end;
$$;

create function public.list_pet_feeding_history(p_pet_id bigint)
returns table (id text, "feederNickname" text, "occurredAt" timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_owner_id uuid := auth.uid();
begin
  if v_owner_id is null or p_pet_id is null or not exists (
    select 1 from public.pets as p where p.id = p_pet_id and p.owner_id = v_owner_id
  ) then
    raise exception using errcode = '42501', message = 'Pet feeding history is not permitted';
  end if;

  -- Use the historical marker rather than today's friendships. Join only the
  -- selected successful feed actors, including those without a profile.
  return query
  select i.id::text,
         nullif(pg_catalog.regexp_replace(p.nickname::text, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''),
         i.occurred_at
  from (
    select pi.id, pi.actor_id, pi.occurred_at
    from public.pet_interactions as pi
    where pi.pet_id = p_pet_id and pi.interaction_type = 'feed'
      and pi.actor_id <> v_owner_id and pi.friend_feed_date is not null
    order by pi.occurred_at desc, pi.id desc
    limit 20
  ) as i
  left join public.profiles as p on p.id = i.actor_id
  order by i.occurred_at desc, i.id desc;
end;
$function$;

alter function public.list_pet_feeding_history(bigint) owner to postgres;
revoke all on function public.list_pet_feeding_history(bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.list_pet_feeding_history(bigint) to authenticated;

do $$
declare
  target regprocedure := 'public.list_pet_feeding_history(bigint)'::regprocedure;
begin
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
    raise exception 'Unexpected pet feeding history RPC privileges';
  end if;
end;
$$;

commit;
