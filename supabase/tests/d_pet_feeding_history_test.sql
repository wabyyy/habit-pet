-- Isolated fixture database only. The local runner supplies profiles, pet types and C's marker column.
begin;

update public.profiles set nickname = '  Feeder B  ' where id = '22222222-2222-4222-8222-222222222222';
update public.profiles set nickname = E' \t\n ' where id = '33333333-3333-4333-8333-333333333333';
insert into public.pets (id, owner_id, pet_type_id, name, experience, adopted_at) overriding system value
select f.id, f.owner_id::uuid, t.id, f.name, 0, now()
from (values (101, '11111111-1111-4111-8111-111111111111', 'Owner pet'),
             (102, '22222222-2222-4222-8222-222222222222', 'Empty pet'),
             (103, '11111111-1111-4111-8111-111111111111', 'Transaction pet')) f(id, owner_id, name)
cross join public.pet_types t where t.code = 'cat';

insert into public.friendships (id, requester_id, recipient_id, status, responded_at) overriding system value
values (101, '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted', now()),
       (102, '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'accepted', now()),
       (103, '44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', 'accepted', now());

insert into public.pet_interactions (id, pet_id, actor_id, interaction_type, occurred_at, friend_feed_date) overriding system value
select 9007199254740990 + n, 101,
       case n when 22 then '33333333-3333-4333-8333-333333333333'::uuid
              when 23 then '44444444-4444-4444-8444-444444444444'::uuid
              else '22222222-2222-4222-8222-222222222222'::uuid end,
       'feed', feed_time, public.c_local_date('11111111-1111-4111-8111-111111111111', feed_time)
from generate_series(1, 23) n
cross join lateral (select '2026-10-01 01:00+00'::timestamptz + make_interval(days => case n when 21 then 23 when 23 then 22 else n end) as feed_time) f;

-- Newer self-feeds and pats must be filtered before truncation.
insert into public.pet_interactions (pet_id, actor_id, interaction_type, occurred_at, friend_feed_date) values
  (101, '11111111-1111-4111-8111-111111111111', 'feed', '2026-12-15', null),
  (101, '11111111-1111-4111-8111-111111111111', 'pat', '2026-12-15', null),
  (102, '22222222-2222-4222-8222-222222222222', 'feed', '2026-12-15', null);

create function pg_temp.assert_history_denied(target bigint) returns void language plpgsql as $$
begin
  perform * from public.list_pet_feeding_history(target);
  raise exception 'Expected feeding history access to be denied';
exception when insufficient_privilege then
  if sqlerrm <> 'Pet feeding history is not permitted' then raise; end if;
end;
$$;

create function pg_temp.assert_owner_history() returns void language plpgsql as $$
declare
  actual text[];
  expected text[] := array(
    select (9007199254740990 + n)::text
    from unnest(array[21, 23, 22] || array(select generate_series(20, 4, -1))) n
  );
  sample jsonb;
begin
  select array_agg(h.id) into actual from public.list_pet_feeding_history(101) h;
  if actual is distinct from expected then
    raise exception 'Expected the latest 20 feeds ordered by time and then numeric ID';
  end if;
  select to_jsonb(h) into sample from public.list_pet_feeding_history(101) h limit 1;
  if sample is distinct from jsonb_build_object('id', expected[1], 'feederNickname', 'Feeder B',
                                              'occurredAt', '2026-10-24 01:00+00'::timestamptz) then
    raise exception 'The response must contain only the text ID, nickname and time';
  end if;
  if (select count(*) from public.list_pet_feeding_history(101) h
      where h.id in (expected[2], expected[3]) and h."feederNickname" is null) <> 2 then
    raise exception 'Blank and null nicknames must both return null';
  end if;
end;
$$;

set local role anon;
do $$ begin
  if has_function_privilege(current_user, 'public.list_pet_feeding_history(bigint)', 'EXECUTE') then
    raise exception 'Anonymous must lack EXECUTE';
  end if;
  begin
    perform * from public.list_pet_feeding_history(101);
    raise exception 'Anonymous RPC invocation was not rejected';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.assert_history_denied(101);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select pg_temp.assert_history_denied(101);
do $$
declare visit jsonb := public.list_friend_pets();
begin
  if not exists (select 1 from jsonb_array_elements(visit->'friends') f
                 where f->>'userId' = '11111111-1111-4111-8111-111111111111'
                   and f->'pets' @> '[{"id":"103","level":1,"stage":"baby","fedToday":false}]') then
    raise exception 'C visit API must expose the accepted friend and their pet';
  end if;
end $$;
do $$ begin
  if exists (select 1 from public.list_pet_feeding_history(102)) then
    raise exception 'Own pet without any friend-feed rows must return zero rows';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
select pg_temp.assert_history_denied(101);
select pg_temp.assert_history_denied(999);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select pg_temp.assert_history_denied(102);
select pg_temp.assert_history_denied(null);
select pg_temp.assert_owner_history();

reset role;
insert into public.habits (id, user_id) values (101, '22222222-2222-4222-8222-222222222222');
insert into public.food_transactions (user_id, amount_delta, reason, habit_id, habit_date, created_at)
values ('22222222-2222-4222-8222-222222222222', 40, 'habit_reward', 101, current_date, now());
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
declare result jsonb;
begin
  result := public.feed_pet(103, '12121212-1212-4212-8212-121212121212');
  if not (result @> '{"friendFeed":true,"foodBalance":20}' and result->>'feedDate' is not null) then
    raise exception 'C feed transaction did not report friend feeding';
  end if;
  if public.feed_pet(103, '12121212-1212-4212-8212-121212121212') is distinct from result then
    raise exception 'C feed replay changed the result';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.list_friend_pets()->'friends') f
                 where f->>'userId' = '11111111-1111-4111-8111-111111111111'
                   and f->'pets' @> '[{"id":"103","fedToday":true}]') then
    raise exception 'C visit API must reflect the successful friend feeding';
  end if;
end $$;
select pg_temp.assert_history_denied(103);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.remove_friend(101);
select pg_temp.assert_owner_history();
do $$ begin
  if (select count(*) from public.list_pet_feeding_history(103) where "feederNickname" = 'Feeder B' and "occurredAt" = now()) <> 1 then
    raise exception 'The C transaction must leave one visible history entry after removal';
  end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select pg_temp.assert_history_denied(101);
do $$ begin
  if exists (select 1 from jsonb_array_elements(public.list_friend_pets()->'friends') f
             where f->>'userId' = '11111111-1111-4111-8111-111111111111') then
    raise exception 'C visit API must revoke visibility after removal';
  end if;
end $$;
reset role;
rollback;
