-- Isolated scratch database only. Requires original respond/remove RPCs,
-- the friendship ACL draft, the display-name migration, and these three
-- fixture profiles. No test rows are committed.
begin;

do $test$
declare
  a constant uuid := '11111111-1111-4111-8111-111111111111';
  b constant uuid := '22222222-2222-4222-8222-222222222222';
  c constant uuid := '33333333-3333-4333-8333-333333333333';
  title_a text;
  title_b text;
  invite_id bigint;
  names jsonb;
begin
  if exists (select 1 from public.friendships)
     or (select count(*) from public.profiles where id in (a,b,c)) <> 3 then
    raise exception 'Fixture precondition failed: use an empty scratch friendships table and three known profiles';
  end if;
  select nickname into title_a from public.profiles where id = a;
  select nickname into title_b from public.profiles where id = b;
  if title_a is null or title_b is null then
    raise exception 'Fixture profiles A and B need nicknames';
  end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.friendships(requester_id, recipient_id)
    values (a,b) returning id into invite_id;

  -- An invoker join cannot see the other person's protected profile.
  if exists (
    select 1 from public.friendships f join public.profiles p on p.id = f.recipient_id
    where f.id = invite_id
  ) then
    raise exception 'Fixture Profiles RLS unexpectedly lets A look up B directly';
  end if;
  select jsonb_agg(to_jsonb(n)) into names from public.get_friend_display_names() n;
  if names is distinct from jsonb_build_array(jsonb_build_object('user_id', b, 'nickname', title_b)) then
    raise exception 'Outgoing pending display-name lookup failed';
  end if;

  perform set_config('request.jwt.claim.sub', b::text, true);
  select jsonb_agg(to_jsonb(n)) into names from public.get_friend_display_names() n;
  if names is distinct from jsonb_build_array(jsonb_build_object('user_id', a, 'nickname', title_a)) then
    raise exception 'Incoming pending display-name lookup failed';
  end if;

  perform set_config('request.jwt.claim.sub', c::text, true);
  if exists (select 1 from public.get_friend_display_names()) then
    raise exception 'Unrelated caller C saw a nickname';
  end if;
  begin
    execute 'select public.get_friend_display_names($1)' using a;
    raise exception 'Arbitrary UUID parameter unexpectedly accepted';
  exception when undefined_function then null;
  end;

  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.respond_friend_request(invite_id, 'accepted');
  if (select count(*) from public.get_friend_display_names() where user_id = a and nickname = title_a) <> 1 then
    raise exception 'Accepted relationship missing for B';
  end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  if (select count(*) from public.get_friend_display_names() where user_id = b and nickname = title_b) <> 1 then
    raise exception 'Accepted relationship missing for A';
  end if;
  if not public.remove_friend(invite_id) then
    raise exception 'Fixture could not remove the accepted relationship';
  end if;
  if exists (select 1 from public.get_friend_display_names()) then
    raise exception 'Removed relationship still visible';
  end if;

  insert into public.friendships(requester_id, recipient_id)
    values (a,b) returning id into invite_id;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.respond_friend_request(invite_id, 'declined');
  if exists (select 1 from public.get_friend_display_names()) then
    raise exception 'Declined relationship leaked to B';
  end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  if exists (select 1 from public.get_friend_display_names()) then
    raise exception 'Declined relationship leaked to A';
  end if;

  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform * from public.get_friend_display_names();
    raise exception 'Authenticated role with no subject must fail';
  exception when insufficient_privilege then null;
  end;
  execute 'set local role anon';
  begin
    perform * from public.get_friend_display_names();
    raise exception 'Anonymous caller must fail';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  raise notice 'Friend display names: pending both ways, accepted, declined, removed, anonymous and unrelated checks passed';
end;
$test$;

rollback;
