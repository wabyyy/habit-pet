-- Read-only API for names on the caller's pending and accepted relationships.
begin;

create function public.get_friend_display_names()
returns table(user_id uuid, nickname text)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  return query
  with counterparties as (
    select distinct case
      when f.requester_id = actor_id then f.recipient_id
      else f.requester_id
    end as id
    from public.friendships as f
    where (f.requester_id = actor_id or f.recipient_id = actor_id)
      and f.status in ('pending', 'accepted')
  )
  select c.id, p.nickname::text
  from counterparties as c
  left join public.profiles as p on p.id = c.id;
end;
$function$;

alter function public.get_friend_display_names() owner to postgres;
revoke all on function public.get_friend_display_names()
  from public, anon, authenticated, service_role;
grant execute on function public.get_friend_display_names() to authenticated;

-- Fail closed if database defaults or inherited grants widen API execution.
do $$
declare
  target regprocedure := 'public.get_friend_display_names()'::regprocedure;
  authenticated_oid oid := 'authenticated'::regrole::oid;
begin
  if has_function_privilege('anon', target, 'EXECUTE')
     or has_function_privilege('service_role', target, 'EXECUTE')
     or not has_function_privilege('authenticated', target, 'EXECUTE')
     or has_function_privilege('authenticated', target, 'EXECUTE WITH GRANT OPTION')
     or exists (
       select 1 from pg_proc p
       cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where p.oid = target
         and a.privilege_type = 'EXECUTE'
         and a.grantee not in (p.proowner, authenticated_oid)
     ) then
    raise exception 'Unexpected friendship display-name RPC privileges';
  end if;
end;
$$;

commit;
