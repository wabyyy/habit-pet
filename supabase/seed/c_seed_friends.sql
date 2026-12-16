-- C 測試資料（12/28）：在 c_seed_demo.sql 的 20 位測試使用者之間加入好友關係與好友餵食。
--
-- 前提：已套用 202612140001_c_friend_feeding.sql，且已執行 c_seed_demo.sql。
-- 執行方式：整份貼到 Supabase SQL Editor 後按 Run。整份在同一筆交易內執行，任何一步失敗都會全部回滾。
-- 範圍：只新增 email 結尾為 @seed.habitpet.test 的測試帳號之間的資料；不修改真實帳號，也不會和真實帳號成為好友。
-- 清除：c_seed_cleanup.sql 會一併刪除這裡產生的好友關係與餵食。重跑前必須先清除並重新執行 c_seed_demo.sql。
--
-- 產生規則（與 feed_pet、pet_interactions_validate 相同）：
--   * 好友關係：每人和下一位、隔三位互為已接受的好友（共 2n 組），另有 4 組等待中、3 組已拒絕。
--   * 好友餵食只發生在「已接受」之後；每位訪客每天對同一隻寵物最多一次，日期以寵物主人的時區計。
--   * 扣訪客自己的飼料（pet_rules.feed_cost），寵物加 pet_rules.feed_experience。
--   * 扣款前確認：當時餘額足夠，而且之後每一筆交易後的餘額仍不小於 0。
--   * 寫入時資料庫觸發器 pet_interactions_validate 會再檢查一次好友關係與日期。

begin;

do $seed$
declare
  c_feed_cost int;
  c_feed_xp   int;
  v_users     uuid[];
  n           int;
  i           int;
  r           record;
  v_pet       record;
  v_tz        text;
  v_d         date;
  v_from      date;
  v_to        date;
  v_occ       timestamptz;
  v_bal       int;
  v_min_after int;
  v_iid       bigint;
  v_feeds     int := 0;
  v_skipped   int := 0;
begin
  perform setseed(0.20261228);

  -- 事前檢查 ---------------------------------------------------------------
  if to_regprocedure('public.list_friend_pets()') is null then
    raise exception '請先套用 supabase/migrations/202612140001_c_friend_feeding.sql。';
  end if;
  select array_agg(u.id order by u.email) into v_users from auth.users u where u.email like '%@seed.habitpet.test';
  n := coalesce(array_length(v_users, 1), 0);
  if n < 10 then
    raise exception '找不到足夠的測試使用者（%/10），請先執行 c_seed_demo.sql。', n;
  end if;
  if exists (select 1 from public.friendships f where f.requester_id = any (v_users) or f.recipient_id = any (v_users)) then
    raise exception '測試帳號已有好友資料。請先執行 c_seed_cleanup.sql，再依序執行 c_seed_demo.sql 與本腳本。';
  end if;
  if exists (select 1 from public.pet_interactions i join public.pets p on p.id = i.pet_id
             where p.owner_id = any (v_users) and i.actor_id <> p.owner_id) then
    raise exception '測試帳號已有好友餵食紀錄，請先清除後重新產生。';
  end if;
  select feed_cost, feed_experience into c_feed_cost, c_feed_xp from public.pet_rules;

  -- 好友關係 ---------------------------------------------------------------
  create temp table _fr (a uuid, b uuid, status text, req_at timestamptz, resp_at timestamptz) on commit drop;
  for i in 0 .. n - 1 loop
    insert into _fr (a, b, status, req_at)
    values (v_users[i + 1], v_users[(i + 1) % n + 1], 'accepted',
            now() - make_interval(days => 20 + floor(random() * 10)::int, hours => floor(random() * 24)::int)),
           (v_users[i + 1], v_users[(i + 3) % n + 1], 'accepted',
            now() - make_interval(days => 15 + floor(random() * 10)::int, hours => floor(random() * 24)::int));
    if i < 4 then
      insert into _fr (a, b, status, req_at)
      values (v_users[i + 1], v_users[(i + 7) % n + 1], 'pending', now() - make_interval(days => 1 + i));
    elsif i < 7 then
      insert into _fr (a, b, status, req_at)
      values (v_users[i + 1], v_users[(i + 9) % n + 1], 'declined', now() - make_interval(days => 10 + i));
    end if;
  end loop;
  update _fr set resp_at = req_at + make_interval(hours => 1 + floor(random() * 47)::int) where status <> 'pending';

  insert into public.friendships (requester_id, recipient_id, status, requested_at, responded_at)
  select a, b, status, req_at, resp_at from _fr;

  -- 好友餵食：每組好友雙向，成為好友的隔天起到昨天（主人時區），每天約 25% 機率來餵一隻 --
  for r in
    select a as visitor, b as owner, resp_at from _fr where status = 'accepted'
    union all
    select b, a, resp_at from _fr where status = 'accepted'
    order by 1, 2
  loop
    select coalesce(timezone, 'Asia/Taipei') into v_tz from public.profiles where id = r.owner;
    v_from := (r.resp_at at time zone v_tz)::date + 1;
    v_to := (now() at time zone v_tz)::date - 1;
    v_d := v_from;
    while v_d <= v_to loop
      if random() < 0.25 then
        select p.id, p.adopted_at into v_pet from public.pets p
        where p.owner_id = r.owner order by random() limit 1;
        v_occ := (v_d + time '19:00' + make_interval(mins => floor(random() * 180)::int)) at time zone v_tz;
        if v_pet.id is not null and v_occ > v_pet.adopted_at and v_occ > r.resp_at and v_occ < now() then
          -- 當時餘額，以及之後每一筆交易後的最低餘額
          select coalesce(sum(amount_delta), 0) into v_bal
          from public.food_transactions where user_id = r.visitor and created_at <= v_occ;
          select min(x.bal) into v_min_after
          from (select created_at, sum(amount_delta) over (order by created_at, id) as bal
                from public.food_transactions where user_id = r.visitor) x
          where x.created_at > v_occ;
          if v_bal >= c_feed_cost and coalesce(v_min_after, c_feed_cost) >= c_feed_cost then
            insert into public.pet_interactions
              (actor_id, pet_id, occurred_at, experience_delta, interaction_type, friend_feed_date)
            values (r.visitor, v_pet.id, v_occ, c_feed_xp, 'feed', v_d)
            returning id into v_iid;
            insert into public.food_transactions (user_id, pet_interaction_id, amount_delta, reason, created_at)
            values (r.visitor, v_iid, -c_feed_cost, 'feed', v_occ);
            update public.pets set experience = experience + c_feed_xp where id = v_pet.id;
            v_feeds := v_feeds + 1;
          else
            v_skipped := v_skipped + 1;
          end if;
        end if;
      end if;
      v_d := v_d + 1;
    end loop;
  end loop;

  raise notice '好友關係 % 組、好友餵食 % 次（因飼料不足略過 % 次）', (select count(*) from _fr), v_feeds, v_skipped;
end
$seed$;

commit;

select f.status as item, count(*) as rows
from public.friendships f
join auth.users u on u.id = f.requester_id and u.email like '%@seed.habitpet.test'
group by f.status
union all
select 'friend_feed', count(*)
from public.pet_interactions i
join public.pets p on p.id = i.pet_id
join auth.users u on u.id = p.owner_id and u.email like '%@seed.habitpet.test'
where i.actor_id <> p.owner_id
order by 1;
